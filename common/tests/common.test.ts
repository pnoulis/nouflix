import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  Language,
  buildMovieQuery,
  buildSubtitleQuery,
  formatSpeed,
  isRedirectStatus,
  resolveResponseBody,
  toPercent,
  validateMovieQuery,
  validateRpcRequest,
  validateSubtitleDownloadParams,
  validateSubtitleQuery,
  validateTorrentDownloadParams,
  validateTorrentListParams,
} from "../build/src/index.js";

describe("query builders", () => {
  test("buildMovieQuery trims strings and omits null, empty, and NaN fields", () => {
    assert.deepEqual(
      buildMovieQuery({ title: "  Dune  ", imdbId: "   ", year: Number.NaN }),
      { title: "Dune" },
    );
    assert.deepEqual(
      buildMovieQuery({
        title: "The Matrix",
        imdbId: "tt0133093",
        year: 1999.8,
      }),
      { title: "The Matrix", imdbId: "tt0133093", year: 1999 },
    );
  });

  test("buildSubtitleQuery includes required language", () => {
    assert.deepEqual(
      buildSubtitleQuery({ imdbId: "tt0120737", language: Language.el }),
      { imdbId: "tt0120737", language: "el" },
    );
  });
});

describe("typia validators", () => {
  test("validateMovieQuery accepts valid movie queries and rejects invalid ones", () => {
    const ok = validateMovieQuery({
      title: "The Matrix",
      imdbId: "tt0133093",
      year: 1999,
    });
    assert.equal(ok.success, true);

    const badYear = validateMovieQuery({ year: "1999" });
    assert.equal(badYear.success, false);

    const badRoot = validateMovieQuery(null);
    assert.equal(badRoot.success, false);
  });

  test("validateSubtitleQuery requires valid language", () => {
    const ok = validateSubtitleQuery({
      title: "Dune",
      language: Language.en,
    });
    assert.equal(ok.success, true);

    const missingLang = validateSubtitleQuery({ title: "Dune" });
    assert.equal(missingLang.success, false);

    const badLang = validateSubtitleQuery({ title: "Dune", language: "fr" });
    assert.equal(badLang.success, false);
  });

  test("validateRpcRequest validates JSON-RPC 2.0 envelopes", () => {
    const ok = validateRpcRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "ping",
    });
    assert.equal(ok.success, true);

    const okNotification = validateRpcRequest({
      jsonrpc: "2.0",
      method: "ping",
    });
    assert.equal(okNotification.success, true);

    const badVersion = validateRpcRequest({
      jsonrpc: "1.0",
      id: 1,
      method: "ping",
    });
    assert.equal(badVersion.success, false);

    const missingMethod = validateRpcRequest({
      jsonrpc: "2.0",
      id: 1,
    });
    assert.equal(missingMethod.success, false);
  });

  test("validateTorrentDownloadParams validates downloadUrl, magnetUrl, and imdbId", () => {
    assert.equal(
      validateTorrentDownloadParams({
        magnetUrl: "magnet:?xt=urn:btih:abc",
        imdbId: "tt0099785",
      }).success,
      true,
    );
    assert.equal(
      validateTorrentDownloadParams({ downloadUrl: "http://example/t.torrent" })
        .success,
      true,
    );
    assert.equal(validateTorrentDownloadParams({ magnetUrl: 123 }).success, false);
    assert.equal(validateTorrentDownloadParams(null).success, false);
  });

  test("validateSubtitleDownloadParams validates file_id and optional metadata", () => {
    assert.equal(validateSubtitleDownloadParams({ file_id: 12345 }).success, true);
    assert.equal(
      validateSubtitleDownloadParams({
        file_id: 12345,
        imdbId: "tt0099785",
        language: Language.en,
        file_name: "Home.Alone.srt",
      }).success,
      true,
    );
    assert.equal(validateSubtitleDownloadParams({}).success, false);
    assert.equal(
      validateSubtitleDownloadParams({ file_id: "12345" }).success,
      false,
    );
    assert.equal(
      validateSubtitleDownloadParams({ file_id: 1, language: "fr" }).success,
      false,
    );
  });

  test("validateTorrentListParams validates filter enum", () => {
    assert.equal(validateTorrentListParams({}).success, true);
    assert.equal(validateTorrentListParams({ filter: "all" }).success, true);
    assert.equal(
      validateTorrentListParams({ filter: "downloading" }).success,
      true,
    );
    assert.equal(
      validateTorrentListParams({ filter: "completed" }).success,
      true,
    );
    assert.equal(validateTorrentListParams({ filter: "paused" }).success, false);
  });
});

describe("torrent normalization helpers", () => {
  test("formatSpeed scales bytes per second cleanly", () => {
    assert.deepEqual(formatSpeed(0), { speed: 0, unit: "B" });
    assert.deepEqual(formatSpeed(-10), { speed: 0, unit: "B" });
    assert.deepEqual(formatSpeed(512), { speed: 512, unit: "B" });
    assert.deepEqual(formatSpeed(131072), { speed: 128, unit: "KB" });
    assert.deepEqual(formatSpeed(2_621_440), { speed: 2.5, unit: "MB" });
    assert.deepEqual(formatSpeed(1024 ** 3 * 1.5), { speed: 1.5, unit: "GB" });
  });

  test("toPercent converts 0..1 ratios to clamped percentages", () => {
    assert.equal(toPercent(0), 0);
    assert.equal(toPercent(-0.5), 0);
    assert.equal(toPercent(0.4567), 45.7);
    assert.equal(toPercent(0.4567, 0), 46);
    assert.equal(toPercent(1), 100);
    assert.equal(toPercent(1.5), 100);
  });
});

describe("http helpers", () => {
  test("isRedirectStatus matches standard redirect codes only", () => {
    assert.equal(isRedirectStatus(301), true);
    assert.equal(isRedirectStatus(302), true);
    assert.equal(isRedirectStatus(307), true);
    assert.equal(isRedirectStatus(304), false);
    assert.equal(isRedirectStatus(200), false);
  });

  test("resolveResponseBody parses json, text, and binary responses", async () => {
    const jsonRes = new Response(JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json; charset=utf-8" },
    });
    assert.deepEqual(await resolveResponseBody(jsonRes), { ok: true });

    const invalidJsonRes = new Response("not-json", {
      headers: { "content-type": "application/json" },
    });
    assert.equal(await resolveResponseBody(invalidJsonRes), "not-json");

    const textRes = new Response("hello", {
      headers: { "content-type": "text/plain" },
    });
    assert.equal(await resolveResponseBody(textRes), "hello");

    const bytes = new Uint8Array([0x64, 0x38, 0x3a, 0x65]);
    const binRes = new Response(bytes, {
      headers: { "content-type": "application/x-bittorrent" },
    });
    assert.deepEqual(await resolveResponseBody(binRes), bytes);
  });
});
