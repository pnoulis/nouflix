import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import type { WebSocket } from "ws";
import { ApiError, ErrCode, type Context } from "../src/api/api.types.ts";
import { downloadTorrent } from "../src/api/routes/downloadTorrent.ts";

function makeCtx(params: unknown): Context {
  return {
    ws: {} as WebSocket,
    req: { jsonrpc: "2.0", id: 1, method: "torrent.download", params },
    state: {},
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("downloadTorrent route", () => {
  test("adds a magnet link via Transmission and returns normalized result", async () => {
    const calls: Array<{ url: string; body?: string }> = [];
    const original = globalThis.fetch;

    mock.method(
      globalThis,
      "fetch",
      async (input: string | URL | Request, init?: RequestInit) => {
        calls.push({
          url: input instanceof URL ? input.toString() : String(input),
          ...(typeof init?.body === "string" ? { body: init.body } : {}),
        });
        return jsonResponse({
          jsonrpc: "2.0",
          id: 1,
          result: {
            torrent_added: {
              id: 7,
              name: "Big Buck Bunny",
              hash_string: "abc123",
            },
          },
        });
      },
    );

    try {
      const magnet = "magnet:?xt=urn:btih:abc123";
      const res = await downloadTorrent(makeCtx({ magnetUrl: magnet }));

      assert.deepEqual(res, {
        id: 7,
        name: "Big Buck Bunny",
        hash_string: "abc123",
        duplicate: false,
      });
      assert.equal(calls.length, 1);
      const reqBody = JSON.parse(calls[0]!.body!) as {
        method: string;
        params: Record<string, unknown>;
      };
      assert.equal(reqBody.method, "torrent_add");
      assert.deepEqual(reqBody.params, { filename: magnet });
    } finally {
      globalThis.fetch = original;
    }
  });

  test("resolves downloadUrl to binary .torrent and handles duplicate response", async () => {
    const torrentBytes = new Uint8Array([100, 56, 58, 97, 110, 110, 111, 117]);
    const calls: Array<{ url: string; body?: string }> = [];
    const original = globalThis.fetch;

    mock.method(
      globalThis,
      "fetch",
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = input instanceof URL ? input.toString() : String(input);
        calls.push({
          url,
          ...(typeof init?.body === "string" ? { body: init.body } : {}),
        });

        if (calls.length === 1) {
          return new Response(torrentBytes, {
            status: 200,
            headers: { "content-type": "application/x-bittorrent" },
          });
        }

        return jsonResponse({
          jsonrpc: "2.0",
          id: 2,
          result: {
            torrent_duplicate: {
              id: 7,
              name: "Big Buck Bunny",
              hash_string: "abc123",
            },
          },
        });
      },
    );

    try {
      const res = await downloadTorrent(
        makeCtx({ downloadUrl: "http://localhost:9696/1/download?link=abc" }),
      );

      assert.deepEqual(res, {
        id: 7,
        name: "Big Buck Bunny",
        hash_string: "abc123",
        duplicate: true,
      });
      assert.equal(calls.length, 2);
      const reqBody = JSON.parse(calls[1]!.body!) as {
        method: string;
        params: Record<string, unknown>;
      };
      assert.equal(reqBody.method, "torrent_add");
      assert.deepEqual(reqBody.params, { metainfo: torrentBytes.toBase64() });
    } finally {
      globalThis.fetch = original;
    }
  });

  test("rejects when neither downloadUrl nor magnetUrl is provided", async () => {
    await assert.rejects(() => downloadTorrent(makeCtx({})), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, ErrCode.InvalidParams);
      return true;
    });
  });

  test("rejects invalid param types", async () => {
    await assert.rejects(
      () => downloadTorrent(makeCtx({ magnetUrl: 123 })),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, ErrCode.InvalidParams);
        return true;
      },
    );
  });
});
