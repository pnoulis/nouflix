import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import {
  createStreamHandler,
  parseRangeHeader,
  srtToVtt,
} from "../src/api/stream.ts";
import type {
  PlayableMediaResult,
  SubtitleTrack,
} from "../src/media/preparer.ts";

describe("parseRangeHeader", () => {
  test("parses explicit, open-ended, and suffix byte ranges", () => {
    assert.deepEqual(parseRangeHeader("bytes=0-99", 1000), {
      start: 0,
      end: 99,
    });
    assert.deepEqual(parseRangeHeader("bytes=100-", 1000), {
      start: 100,
      end: 999,
    });
    assert.deepEqual(parseRangeHeader("bytes=-50", 1000), {
      start: 950,
      end: 999,
    });
    assert.deepEqual(parseRangeHeader("bytes=0-9999", 100), {
      start: 0,
      end: 99,
    });
  });

  test("returns null for invalid or unsatisfiable ranges", () => {
    assert.equal(parseRangeHeader("bytes=1000-1200", 1000), null);
    assert.equal(parseRangeHeader("bytes=500-100", 1000), null);
    assert.equal(parseRangeHeader("items=0-10", 1000), null);
    assert.equal(parseRangeHeader("bytes=-0", 1000), null);
    assert.equal(parseRangeHeader("bytes=-", 1000), null);
  });
});

describe("srtToVtt", () => {
  test("converts SRT timestamps and CRLF/BOM to WebVTT", () => {
    const srt = "\uFEFF1\r\n00:00:01,250 --> 00:00:03,500\r\nHello world\r\n";
    assert.equal(
      srtToVtt(srt),
      "WEBVTT\n\n1\n00:00:01.250 --> 00:00:03.500\nHello world\n",
    );
  });
});

describe("createStreamHandler", () => {
  test("serves full file, 206 partial ranges, HEAD, /watch HTML, /subtitles VTT, and error codes", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "nouflix-stream-"));
    const videoFile = path.join(tmpDir, "clip.mp4");
    const subFile = path.join(tmpDir, "clip.en.srt");
    const content = "0123456789abcdefghijklmnopqrstuvwxyz";
    await fs.writeFile(videoFile, content);
    await fs.writeFile(
      subFile,
      "1\n00:00:01,000 --> 00:00:02,500\nHello captions!\n",
    );

    const mediaById: Record<number, PlayableMediaResult> = {
      1: {
        status: "ready",
        title: "Home Alone <1990>",
        filePath: videoFile,
        mimeType: "video/mp4",
        subtitleDirs: [tmpDir],
      },
      2: { status: "preparing" },
      3: { status: "unavailable" },
    };

    const tracksById: Record<number, SubtitleTrack[]> = {
      1: [
        {
          fileName: "clip.en.srt",
          filePath: subFile,
          lang: "en",
          label: "English",
        },
      ],
    };

    const handler = createStreamHandler({
      getPlayableMedia: async (id) =>
        mediaById[id] ?? { status: "not_found" },
      listSubtitles: async (id) => tracksById[id] ?? [],
    });

    const server = http.createServer((req, res) => {
      void handler(req, res);
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      // Full GET
      const fullRes = await fetch(`${base}/stream/1`);
      assert.equal(fullRes.status, 200);
      assert.equal(fullRes.headers.get("content-type"), "video/mp4");
      assert.equal(fullRes.headers.get("accept-ranges"), "bytes");
      assert.equal(await fullRes.text(), content);

      // Partial GET (206)
      const rangeRes = await fetch(`${base}/stream/1`, {
        headers: { range: "bytes=10-15" },
      });
      assert.equal(rangeRes.status, 206);
      assert.equal(
        rangeRes.headers.get("content-range"),
        `bytes 10-15/${content.length}`,
      );
      assert.equal(rangeRes.headers.get("content-length"), "6");
      assert.equal(await rangeRes.text(), "abcdef");

      // HEAD
      const headRes = await fetch(`${base}/stream/1`, { method: "HEAD" });
      assert.equal(headRes.status, 200);
      assert.equal(headRes.headers.get("content-length"), String(content.length));
      assert.equal(await headRes.text(), "");

      // Unsatisfiable range (416)
      const badRangeRes = await fetch(`${base}/stream/1`, {
        headers: { range: "bytes=9999-" },
      });
      assert.equal(badRangeRes.status, 416);

      // Preparing (409)
      const prepRes = await fetch(`${base}/stream/2`);
      assert.equal(prepRes.status, 409);

      // Unavailable / unknown / non-stream paths (404)
      assert.equal((await fetch(`${base}/stream/3`)).status, 404);
      assert.equal((await fetch(`${base}/stream/999`)).status, 404);
      assert.equal((await fetch(`${base}/favicon.ico`)).status, 404);

      // /watch/:id HTML player with escaped title and <track>
      const watchRes = await fetch(`${base}/watch/1`);
      assert.equal(watchRes.status, 200);
      assert.match(watchRes.headers.get("content-type") ?? "", /text\/html/);
      const html = await watchRes.text();
      assert.ok(html.includes("Home Alone &lt;1990&gt;"));
      assert.ok(html.includes('src="/stream/1"'));
      assert.ok(html.includes('src="/subtitles/1/clip.en.srt"'));
      assert.ok(html.includes('label="English"'));

      // /subtitles/:id/:file converted to WebVTT
      const subRes = await fetch(`${base}/subtitles/1/clip.en.srt`);
      assert.equal(subRes.status, 200);
      assert.match(subRes.headers.get("content-type") ?? "", /text\/vtt/);
      assert.equal(
        await subRes.text(),
        "WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.500\nHello captions!\n",
      );

      // Missing subtitle (404)
      assert.equal((await fetch(`${base}/subtitles/1/missing.srt`)).status, 404);

      // Unsupported method (405)
      const postRes = await fetch(`${base}/stream/1`, { method: "POST" });
      assert.equal(postRes.status, 405);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
