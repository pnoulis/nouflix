import fs from "node:fs";
import fsp from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { PlayableMediaResult } from "../media/preparer.ts";

export type ByteRange = {
  start: number;
  end: number;
};

export type PlayableMediaLookup = {
  getPlayableMedia(torrentId: number): Promise<PlayableMediaResult>;
};

export function parseRangeHeader(
  rangeHeader: string,
  fileSize: number,
): ByteRange | null {
  if (fileSize <= 0) return null;

  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return null;

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;

  let start: number;
  let end: number;

  if (!rawStart) {
    const suffixLength = Number.parseInt(rawEnd!, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd ? Number.parseInt(rawEnd, 10) : fileSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    if (start >= fileSize) return null;
    end = Math.min(end, fileSize - 1);
  }

  if (start < 0 || end < start) return null;
  return { start, end };
}

function sendText(
  res: ServerResponse,
  statusCode: number,
  message: string,
  extraHeaders?: Record<string, string>,
): void {
  res.writeHead(statusCode, {
    "content-type": "text/plain; charset=utf-8",
    ...extraHeaders,
  });
  res.end(message);
}

export function createStreamHandler(lookup: PlayableMediaLookup) {
  return async function handleHttpRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD") {
      sendText(res, 405, "Method Not Allowed", { allow: "GET, HEAD" });
      return;
    }

    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    const match = /^\/stream\/(\d+)$/.exec(pathname);
    if (!match) {
      sendText(res, 404, "Not Found");
      return;
    }

    const torrentId = Number.parseInt(match[1]!, 10);
    if (!Number.isSafeInteger(torrentId) || torrentId <= 0) {
      sendText(res, 400, "Invalid torrent id");
      return;
    }

    let media: PlayableMediaResult;
    try {
      media = await lookup.getPlayableMedia(torrentId);
    } catch (err) {
      console.error(`Error resolving stream for torrent ${torrentId}:`, err);
      sendText(res, 500, "Failed to resolve torrent media");
      return;
    }

    if (media.status === "preparing") {
      sendText(res, 409, "Movie is still preparing for streaming");
      return;
    }

    if (media.status === "failed") {
      sendText(res, 500, "Movie conversion failed");
      return;
    }

    if (media.status !== "ready") {
      sendText(res, 404, "No playable video found for this torrent");
      return;
    }

    let stat: fs.Stats;
    try {
      stat = await fsp.stat(media.filePath);
    } catch {
      sendText(res, 404, "Media file not found on disk");
      return;
    }

    const fileSize = stat.size;
    const rangeHeader = req.headers.range;

    if (rangeHeader) {
      const range = parseRangeHeader(rangeHeader, fileSize);
      if (!range) {
        res.writeHead(416, { "content-range": `bytes */${fileSize}` });
        res.end();
        return;
      }

      const chunkSize = range.end - range.start + 1;
      res.writeHead(206, {
        "content-type": media.mimeType,
        "content-length": String(chunkSize),
        "content-range": `bytes ${range.start}-${range.end}/${fileSize}`,
        "accept-ranges": "bytes",
      });

      if (method === "HEAD") {
        res.end();
        return;
      }

      const stream = fs.createReadStream(media.filePath, {
        start: range.start,
        end: range.end,
      });
      res.on("close", () => stream.destroy());
      stream.on("error", (err) => {
        console.error(`Error streaming "${media.filePath}":`, err);
        if (!res.headersSent) sendText(res, 500, "Stream read error");
        else res.destroy();
      });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      "content-type": media.mimeType,
      "content-length": String(fileSize),
      "accept-ranges": "bytes",
    });

    if (method === "HEAD") {
      res.end();
      return;
    }

    const stream = fs.createReadStream(media.filePath);
    res.on("close", () => stream.destroy());
    stream.on("error", (err) => {
      console.error(`Error streaming "${media.filePath}":`, err);
      if (!res.headersSent) sendText(res, 500, "Stream read error");
      else res.destroy();
    });
    stream.pipe(res);
  };
}
