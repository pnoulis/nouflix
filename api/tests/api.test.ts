import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import {
  ErrCode,
  ErrMsg,
  type ErrorResponse,
  type Request,
  type Response,
} from "../src/api/api.types.ts";
import type { SearchResponse as ProwlarrSearchResponse } from "../src/indexers/prowlarr.types.ts";
import type { SearchResponse as OpenSubsSearchResponse } from "../src/subtitles/opensubs.types.ts";
import { Language } from "nouflix-common";
import movies from "./data/movies.json" with { type: "json" };

const TEST_PORT = process.env.NOUFLIX_API_TEST_PORT;
if (!TEST_PORT) {
  throw new Error("Missing required environment variable NOUFLIX_API_TEST_PORT");
}
const NOUFLIX_API_URI = `ws://localhost:${TEST_PORT}`;

function sendRequest<R = unknown>(
  req: Request,
): Promise<Response<R> | ErrorResponse> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(NOUFLIX_API_URI);

    ws.addEventListener("open", () => {
      ws.send(JSON.stringify(req));
    });

    ws.addEventListener("message", (event) => {
      const data = JSON.parse(String(event.data)) as
        | Response<R>
        | ErrorResponse;
      ws.close();
      resolve(data);
    });

    ws.addEventListener("error", (err) => {
      ws.close();
      reject(err);
    });
  });
}

describe("api", () => {
  let server: ChildProcess;

  before(async () => {
    const apiEntry = new URL("../src/api/api.js", import.meta.url);
    server = spawn(process.execPath, [apiEntry.pathname], {
      env: { ...process.env, NOUFLIX_API_WS_PORT: TEST_PORT },
    });

    await new Promise<void>((resolve, reject) => {
      server.stdout?.on("data", (chunk: Buffer) => {
        if (chunk.toString().includes("ws server listening")) resolve();
      });
      server.once("error", reject);
      server.once("exit", (code) =>
        reject(new Error(`API server exited early with code ${code}`)),
      );
    });
  });

  after(() => {
    server.kill("SIGTERM");
  });

  test("ping returns pong", async () => {
    const res = await sendRequest<string>({
      jsonrpc: "2.0",
      id: 1,
      method: "ping",
    });

    assert.deepEqual(res, {
      jsonrpc: "2.0",
      id: 1,
      result: "pong",
    });
  });

  test("torrent.search returns InvalidParams error when params are invalid", async () => {
    const res = await sendRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "torrent.search",
      params: { year: "not-a-number" },
    });

    assert.ok("error" in res, "expected an error response");
    assert.equal(res.id, 2);
    assert.equal(res.error.code, ErrCode.InvalidParams);
    assert.equal(res.error.message, ErrMsg.ERR_INVALID_PARAMS);
  });

  test("torrent.search returns results for a valid movie query", async () => {
    const res = await sendRequest<{ data: ProwlarrSearchResponse }>({
      jsonrpc: "2.0",
      id: 3,
      method: "torrent.search",
      params: movies[0],
    });

    assert.ok("result" in res, "expected a success response");
    assert.equal(res.id, 3);
    assert.ok(Array.isArray(res.result.data), "expected data to be an array");
    assert.ok(res.result.data.length > 0, "expected at least one torrent");
  });

  test("subtitle.search returns InvalidParams error when params are invalid", async () => {
    const res = await sendRequest({
      jsonrpc: "2.0",
      id: 4,
      method: "subtitle.search",
      params: { language: Language.en },
    });

    assert.ok("error" in res, "expected an error response");
    assert.equal(res.id, 4);
    assert.equal(res.error.code, ErrCode.InvalidParams);
    assert.equal(res.error.message, ErrMsg.ERR_INVALID_PARAMS);
  });

  test("subtitle.search returns results for a valid subtitle query", async () => {
    const res = await sendRequest<{ data: OpenSubsSearchResponse }>({
      jsonrpc: "2.0",
      id: 5,
      method: "subtitle.search",
      params: { ...movies[0], language: Language.en },
    });

    assert.ok("result" in res, "expected a success response");
    assert.equal(res.id, 5);
    assert.ok(
      Array.isArray(res.result.data.data),
      "expected subtitle data to be an array",
    );
    assert.ok(
      res.result.data.data.length > 0,
      "expected at least one subtitle",
    );
  });
});
