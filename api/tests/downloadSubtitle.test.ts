import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { WebSocket } from "ws";
import { Language } from "nouflix-common";
import { ApiError, ErrCode, type Context } from "../src/api/api.types.ts";
import { downloadSubtitle } from "../src/api/routes/downloadSubtitle.ts";
import {
  downloadSubtitleFile,
  normalizeImdbId,
  requestSubtitleDownload,
  sanitizeSubtitleFileName,
} from "../src/subtitles/opensubs.ts";

function makeCtx(params: unknown): Context {
  return {
    ws: {} as WebSocket,
    req: { jsonrpc: "2.0", id: 1, method: "subtitle.download", params },
    state: {},
  };
}

describe("opensubs download helpers", () => {
  test("normalizeImdbId normalizes valid IDs and rejects invalid values", () => {
    assert.equal(normalizeImdbId("  TT0099785  "), "tt0099785");
    assert.equal(normalizeImdbId(""), null);
    assert.equal(normalizeImdbId(undefined), null);
    assert.throws(() => normalizeImdbId("../etc/passwd"), /Invalid imdbId/);
    assert.throws(() => normalizeImdbId("0099785"), /Invalid imdbId/);
  });

  test("sanitizeSubtitleFileName strips traversal, ensures .srt, and appends language", () => {
    assert.equal(
      sanitizeSubtitleFileName("../../evil/Home.Alone.srt", 42, Language.en),
      "Home.Alone.en.srt",
    );
    assert.equal(
      sanitizeSubtitleFileName("Home.Alone.en.srt", 42, Language.en),
      "Home.Alone.en.srt",
    );
    assert.equal(
      sanitizeSubtitleFileName("Home.Alone", 42, Language.el),
      "Home.Alone.el.srt",
    );
    assert.equal(sanitizeSubtitleFileName("", 42), "subtitle-42.srt");
  });

  test("requestSubtitleDownload posts file_id and surfaces 406 quota messages", async () => {
    const original = globalThis.fetch;
    let capturedBody = "";
    let capturedApiKey: string | null = null;

    mock.method(
      globalThis,
      "fetch",
      async (_input: string | URL | Request, init?: RequestInit) => {
        capturedBody = String(init?.body ?? "");
        capturedApiKey = new Headers(init?.headers).get("api-key");
        return new Response(
          JSON.stringify({
            link: "https://cdn.opensubtitles.com/sub.srt",
            file_name: "Home.Alone.1990.srt",
            requests: 1,
            remaining: 4,
            message: "Your quota will be renewed in 24 hours",
            reset_time: "24 hours",
            reset_time_utc: "2026-12-15T00:00:00Z",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    );

    try {
      const info = await requestSubtitleDownload(999);
      assert.equal(info.link, "https://cdn.opensubtitles.com/sub.srt");
      assert.equal(info.remaining, 4);
      assert.deepEqual(JSON.parse(capturedBody), {
        file_id: 999,
        sub_format: "srt",
      });
      assert.ok(capturedApiKey);
    } finally {
      globalThis.fetch = original;
    }

    mock.method(globalThis, "fetch", async () =>
      new Response(
        JSON.stringify({ message: "You have downloaded your allowed 5 subtitles" }),
        { status: 406, headers: { "content-type": "application/json" } },
      ),
    );
    try {
      await assert.rejects(
        () => requestSubtitleDownload(999),
        /allowed 5 subtitles/,
      );
    } finally {
      globalThis.fetch = original;
    }
  });

  test("downloadSubtitleFile saves .srt into complete/<imdbId>/ and falls back to subtitles/", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "nouflix-sub-"));
    const srtBody = "1\n00:00:01,000 --> 00:00:03,000\nKeep the change, ya filthy animal.\n";
    const original = globalThis.fetch;

    let call = 0;
    mock.method(globalThis, "fetch", async () => {
      const step = call++ % 2;
      if (step === 0) {
        return new Response(
          JSON.stringify({
            link: "https://cdn.opensubtitles.com/download/123",
            file_name: "Home.Alone.1990.srt",
            requests: 1,
            remaining: 4,
            message: "ok",
            reset_time: "",
            reset_time_utc: "",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(srtBody, {
        status: 200,
        headers: { "content-type": "text/plain" },
      });
    });

    try {
      // With imdbId -> complete/<imdbId>/
      const resWithImdb = await downloadSubtitleFile(123, {
        imdbId: "TT0099785",
        language: Language.en,
        downloadsDir: tmpDir,
      });
      assert.deepEqual(resWithImdb, {
        file_id: 123,
        file_name: "Home.Alone.1990.en.srt",
        remaining: 4,
        message: "ok",
      });
      const savedPath = path.join(
        tmpDir,
        "complete",
        "tt0099785",
        "Home.Alone.1990.en.srt",
      );
      assert.equal(await fs.readFile(savedPath, "utf8"), srtBody);

      // Without imdbId -> subtitles/
      const resFallback = await downloadSubtitleFile(124, {
        downloadsDir: tmpDir,
      });
      assert.equal(resFallback.file_name, "Home.Alone.1990.srt");
      const fallbackPath = path.join(tmpDir, "subtitles", "Home.Alone.1990.srt");
      assert.equal(await fs.readFile(fallbackPath, "utf8"), srtBody);
    } finally {
      globalThis.fetch = original;
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("downloadSubtitle route", () => {
  test("rejects invalid file_id or malformed imdbId", async () => {
    await assert.rejects(
      () => downloadSubtitle(makeCtx({ file_id: 0 })),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, ErrCode.InvalidParams);
        return true;
      },
    );

    await assert.rejects(
      () => downloadSubtitle(makeCtx({ file_id: 12, imdbId: "../bad" })),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, ErrCode.InvalidParams);
        return true;
      },
    );

    await assert.rejects(
      () => downloadSubtitle(makeCtx({ file_id: "not-a-number" })),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, ErrCode.InvalidParams);
        return true;
      },
    );
  });
});
