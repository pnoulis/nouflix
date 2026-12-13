import http from "node:http";
import os from "node:os";

const rawPort = process.env.TRACKER_PORT ?? process.argv[2];
const PORT = Number(rawPort);
if (!rawPort || !Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("Missing or invalid environment variable TRACKER_PORT");
}
const HOST = process.env.TRACKER_HOST;
if (!HOST) {
  throw new Error("Missing required environment variable TRACKER_HOST");
}
const ANNOUNCE_INTERVAL = 10; // seconds (short for fast local testing)
const PEER_TTL_MS = 5 * 60 * 1000;

/**
 * Map<infoHashHex, Map<peerKey, { ip: string, port: number, peerId: Buffer, left: number, updatedAt: number }>>
 */
const swarms = new Map();

/**
 * Decode a percent-encoded query value into raw bytes without UTF-8 mangling.
 * Required for BitTorrent's 20-byte binary `info_hash` and `peer_id`.
 */
function percentDecodeToBuffer(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    if (str[i] === "%" && i + 2 < str.length) {
      const hex = str.slice(i + 1, i + 3);
      const val = Number.parseInt(hex, 16);
      if (!Number.isNaN(val)) {
        bytes.push(val);
        i += 2;
        continue;
      }
    }
    bytes.push(str.charCodeAt(i) & 0xff);
  }
  return Buffer.from(bytes);
}

function parseRawQuery(rawUrl) {
  const qIndex = rawUrl.indexOf("?");
  if (qIndex === -1) return new Map();
  const query = rawUrl.slice(qIndex + 1);
  const params = new Map();
  for (const part of query.split("&")) {
    if (!part) continue;
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) {
      params.set(part, "");
    } else {
      params.set(part.slice(0, eqIndex), part.slice(eqIndex + 1));
    }
  }
  return params;
}

function normalizeIpv4(addr) {
  if (!addr) return null;
  if (addr.startsWith("::ffff:")) return addr.slice(7);
  if (addr === "::1") return "127.0.0.1";
  const parts = addr.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return addr;
}

function bencode(value) {
  if (typeof value === "number") {
    return Buffer.from(`i${Math.trunc(value)}e`, "ascii");
  }
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([Buffer.from(`${value.length}:`, "ascii"), value]);
  }
  if (typeof value === "string") {
    const buf = Buffer.from(value, "utf8");
    return Buffer.concat([Buffer.from(`${buf.length}:`, "ascii"), buf]);
  }
  if (Array.isArray(value)) {
    return Buffer.concat([
      Buffer.from("l", "ascii"),
      ...value.map((item) => bencode(item)),
      Buffer.from("e", "ascii"),
    ]);
  }
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    const parts = [Buffer.from("d", "ascii")];
    for (const key of keys) {
      parts.push(bencode(key), bencode(value[key]));
    }
    parts.push(Buffer.from("e", "ascii"));
    return Buffer.concat(parts);
  }
  throw new TypeError(`Unsupported bencode type: ${typeof value}`);
}

function encodeCompactPeers(peers) {
  const chunks = [];
  for (const peer of peers) {
    const octets = peer.ip.split(".").map(Number);
    if (octets.length !== 4) continue;
    const buf = Buffer.allocUnsafe(6);
    buf[0] = octets[0];
    buf[1] = octets[1];
    buf[2] = octets[2];
    buf[3] = octets[3];
    buf.writeUInt16BE(peer.port, 4);
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function pruneStalePeers(swarm, now) {
  for (const [key, peer] of swarm) {
    if (now - peer.updatedAt > PEER_TTL_MS) {
      swarm.delete(key);
    }
  }
}

function sendBencode(res, payload) {
  const body = bencode(payload);
  res.writeHead(200, {
    "Content-Type": "text/plain",
    "Content-Length": body.length,
  });
  res.end(body);
}

function handleAnnounce(req, res) {
  const params = parseRawQuery(req.url ?? "");
  const rawInfoHash = params.get("info_hash");
  const rawPeerId = params.get("peer_id");
  const port = Number(params.get("port"));
  const left = Number(params.get("left") ?? 0);
  const event = params.get("event") ?? "";
  const compact = params.get("compact") !== "0";

  if (!rawInfoHash || !rawPeerId || !Number.isInteger(port) || port <= 0 || port > 65535) {
    sendBencode(res, { "failure reason": "Missing or invalid info_hash, peer_id, or port" });
    return;
  }

  const infoHashBuf = percentDecodeToBuffer(rawInfoHash);
  const peerIdBuf = percentDecodeToBuffer(rawPeerId);
  if (infoHashBuf.length !== 20) {
    sendBencode(res, { "failure reason": `Invalid info_hash length: ${infoHashBuf.length}` });
    return;
  }

  const remoteIp = normalizeIpv4(params.get("ip") || req.socket.remoteAddress);
  if (!remoteIp) {
    sendBencode(res, { "failure reason": "Only IPv4 peers are supported by this local tracker" });
    return;
  }

  const infoHashHex = infoHashBuf.toString("hex");
  const peerKey = `${remoteIp}:${port}`;
  const now = Date.now();

  let swarm = swarms.get(infoHashHex);
  if (!swarm) {
    swarm = new Map();
    swarms.set(infoHashHex, swarm);
  }
  pruneStalePeers(swarm, now);

  if (event === "stopped") {
    swarm.delete(peerKey);
    if (swarm.size === 0) swarms.delete(infoHashHex);
  } else {
    swarm.set(peerKey, {
      ip: remoteIp,
      port,
      peerId: peerIdBuf,
      left: Number.isFinite(left) ? left : 0,
      updatedAt: now,
    });
  }

  let complete = 0;
  let incomplete = 0;
  const otherPeers = [];
  for (const [key, peer] of swarm) {
    if (peer.left === 0) complete++;
    else incomplete++;
    if (key !== peerKey) otherPeers.push(peer);
  }

  console.log(
    `[announce] hash=${infoHashHex.slice(0, 12)}... peer=${peerKey} event=${event || "update"} left=${left} -> returning ${otherPeers.length} peer(s) (seeders=${complete}, leechers=${incomplete})`,
  );

  const response = {
    interval: ANNOUNCE_INTERVAL,
    complete,
    incomplete,
    peers: compact
      ? encodeCompactPeers(otherPeers)
      : otherPeers.map((p) => ({
          "peer id": p.peerId,
          ip: p.ip,
          port: p.port,
        })),
  };

  sendBencode(res, response);
}

function handleStatus(res) {
  const now = Date.now();
  const data = {};
  for (const [hash, swarm] of swarms) {
    pruneStalePeers(swarm, now);
    data[hash] = [...swarm.values()].map(({ ip, port, left, updatedAt }) => ({
      ip,
      port,
      role: left === 0 ? "seeder" : "leecher",
      left,
      ageSeconds: Math.round((now - updatedAt) / 1000),
    }));
  }
  const body = JSON.stringify(data, null, 2);
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  if (req.method === "GET" && path === "/announce") {
    handleAnnounce(req, res);
    return;
  }
  if (req.method === "GET" && path === "/status") {
    handleStatus(res);
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not Found\n");
});

function listReachableAddresses() {
  const interfaces = os.networkInterfaces();
  const addrs = [];
  for (const [name, entries] of Object.entries(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        addrs.push({ name, address: entry.address });
      }
    }
  }
  return addrs;
}

server.listen(PORT, HOST, () => {
  console.log(`Local BitTorrent tracker listening on http://${HOST}:${PORT}`);
  console.log(`Status endpoint: http://127.0.0.1:${PORT}/status`);
  const addrs = listReachableAddresses();
  if (addrs.length > 0) {
    console.log("Announce URLs reachable from host & Docker:");
    for (const { name, address } of addrs) {
      console.log(`  - http://${address}:${PORT}/announce  (${name})`);
    }
  }
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
