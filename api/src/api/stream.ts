import fs from "node:fs";
import fsp from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  PlayableMediaResult,
  SubtitleTrack,
} from "../media/preparer.ts";

export type ByteRange = {
  start: number;
  end: number;
};

export type PlayableMediaLookup = {
  getPlayableMedia(torrentId: number): Promise<PlayableMediaResult>;
  listSubtitles?(torrentId: number): Promise<SubtitleTrack[]>;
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

export function decodeSubtitleBytes(bytes: Uint8Array, lang: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    const fallback = lang === "el" ? "windows-1253" : "windows-1252";
    return new TextDecoder(fallback).decode(bytes);
  }
}

export function srtToVtt(srt: string): string {
  const normalized = srt
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(
      /(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})/g,
      "$1.$2 --> $3.$4",
    );

  if (normalized.trimStart().startsWith("WEBVTT")) {
    return normalized;
  }
  return `WEBVTT\n\n${normalized}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderWatchPage(
  torrentId: number,
  title: string,
  tracks: SubtitleTrack[],
): string {
  const trackTags = tracks
    .map((track, idx) => {
      const src = `/subtitles/${torrentId}/${encodeURIComponent(track.fileName)}`;
      const defaultAttr = idx === 0 ? " default" : "";
      return `      <track kind="subtitles" src="${escapeHtml(src)}" srclang="${escapeHtml(track.lang)}" label="${escapeHtml(track.label)}"${defaultAttr} />`;
    })
    .join("\n");

  const safeTitle = escapeHtml(title || `Movie #${torrentId}`);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle} — Nouflix</title>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #000;
        display: grid;
        place-items: center;
      }
      video {
        width: 100%;
        height: 100%;
        max-height: 100vh;
        outline: none;
      }
    </style>
  </head>
  <body>
    <video controls autoplay playsinline src="/stream/${torrentId}">
${trackTags}
    </video>
  </body>
</html>
`;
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

function parseTorrentId(raw: string): number | null {
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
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

    // 1. HTML5 player page: GET /watch/:id
    const watchMatch = /^\/watch\/(\d+)$/.exec(pathname);
    if (watchMatch) {
      const torrentId = parseTorrentId(watchMatch[1]!);
      if (!torrentId) {
        sendText(res, 400, "Invalid torrent id");
        return;
      }

      let media: PlayableMediaResult;
      try {
        media = await lookup.getPlayableMedia(torrentId);
      } catch (err) {
        console.error(`Error resolving watch page for torrent ${torrentId}:`, err);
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

      const tracks = lookup.listSubtitles
        ? await lookup.listSubtitles(torrentId)
        : [];
      const html = renderWatchPage(torrentId, media.title, tracks);
      const body = Buffer.from(html, "utf8");
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-length": String(body.length),
      });
      res.end(method === "HEAD" ? undefined : body);
      return;
    }

    // 2. WebVTT subtitle track: GET /subtitles/:id/:fileName
    const subMatch = /^\/subtitles\/(\d+)\/([^/]+)$/.exec(pathname);
    if (subMatch) {
      const torrentId = parseTorrentId(subMatch[1]!);
      if (!torrentId) {
        sendText(res, 400, "Invalid torrent id");
        return;
      }

      let requestedName: string;
      try {
        requestedName = decodeURIComponent(subMatch[2]!);
      } catch {
        sendText(res, 400, "Invalid subtitle filename");
        return;
      }

      if (
        !requestedName ||
        requestedName.includes("/") ||
        requestedName.includes("\\") ||
        requestedName.includes("..")
      ) {
        sendText(res, 400, "Invalid subtitle filename");
        return;
      }

      const tracks = lookup.listSubtitles
        ? await lookup.listSubtitles(torrentId)
        : [];
      const track = tracks.find((t) => t.fileName === requestedName);
      if (!track) {
        sendText(res, 404, "Subtitle track not found");
        return;
      }

      let rawBytes: Uint8Array;
      try {
        rawBytes = await fsp.readFile(track.filePath);
      } catch {
        sendText(res, 404, "Subtitle file not found on disk");
        return;
      }

      const vtt = srtToVtt(decodeSubtitleBytes(rawBytes, track.lang));
      const body = Buffer.from(vtt, "utf8");
      res.writeHead(200, {
        "content-type": "text/vtt; charset=utf-8",
        "content-length": String(body.length),
      });
      res.end(method === "HEAD" ? undefined : body);
      return;
    }

    // 3. Video stream: GET/HEAD /stream/:id
    const match = /^\/stream\/(\d+)$/.exec(pathname);
    if (!match) {
      sendText(res, 404, "Not Found");
      return;
    }

    const torrentId = parseTorrentId(match[1]!);
    if (!torrentId) {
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
