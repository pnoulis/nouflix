import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { addTorrent, sendRequest } from "../src/torrents/transmission.ts";

const sampleMethod = "session_get";
const samplePayload = {};

type FetchCall = {
  url: string;
  method?: string | undefined;
  headers?: Record<string, string> | undefined;
  body?: string | undefined;
};

function mockFetch(responses: Response[]) {
  const calls: FetchCall[] = [];
  let idx = 0;

  const original = globalThis.fetch;
  mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: input instanceof URL ? input.toString() : String(input),
        method: init?.method,
        headers: init?.headers as Record<string, string> | undefined,
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      const res = responses[idx++];
      if (!res) throw new Error(`Unexpected fetch call #${idx}`);
      return res;
    },
  );

  return {
    calls,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("sendRequest", () => {
  test("handles 409 session-id handshake and caches token for subsequent requests", async () => {
    const { calls, restore } = mockFetch([
      new Response("409 Conflict", {
        status: 409,
        headers: { "x-transmission-session-id": "tok-123" },
      }),
      jsonResponse({ jsonrpc: "2.0", id: 1, result: { version: "4.1.0" } }),
      jsonResponse({ jsonrpc: "2.0", id: 1, result: { version: "4.1.0" } }),
    ]);

    try {
      const first = await sendRequest(sampleMethod, samplePayload);
      assert.deepEqual(first, {
        jsonrpc: "2.0",
        id: 1,
        result: { version: "4.1.0" },
      });

      const second = await sendRequest(sampleMethod, samplePayload);
      assert.deepEqual(second, {
        jsonrpc: "2.0",
        id: 1,
        result: { version: "4.1.0" },
      });

      assert.equal(calls.length, 3);
      assert.equal(calls[0]!.url, "http://localhost:9092/transmission/rpc");
      assert.equal(calls[0]!.method, "POST");
      assert.equal(calls[0]!.headers?.["content-type"], "application/json");
      assert.deepEqual(JSON.parse(calls[0]!.body!), {
        jsonrpc: "2.0",
        id: 1,
        method: sampleMethod,
        params: samplePayload,
      });

      assert.equal(calls[1]!.headers?.["x-transmission-session-id"], "tok-123");
      assert.equal(calls[2]!.headers?.["x-transmission-session-id"], "tok-123");
    } finally {
      restore();
    }
  });

  test("throws when 409 response is missing x-transmission-session-id header", async () => {
    const { restore } = mockFetch([
      new Response("409 Conflict", { status: 409 }),
    ]);

    try {
      await assert.rejects(() => sendRequest(sampleMethod, samplePayload), {
        message: "409 response missing x-transmission-session-id header",
      });
    } finally {
      restore();
    }
  });

  test("throws after exhausting retry attempts on repeated 409s", async () => {
    const { calls, restore } = mockFetch([
      new Response("409", {
        status: 409,
        headers: { "x-transmission-session-id": "tok-a" },
      }),
      new Response("409", {
        status: 409,
        headers: { "x-transmission-session-id": "tok-b" },
      }),
    ]);

    try {
      await assert.rejects(() => sendRequest(sampleMethod, samplePayload, 2), {
        message: "Too many recursive transmission requests",
      });
      assert.equal(calls.length, 2);
    } finally {
      restore();
    }
  });

  test("throws on non-OK HTTP status with response body as cause", async () => {
    const { restore } = mockFetch([
      new Response("Internal Server Error", {
        status: 500,
        headers: { "content-type": "text/plain" },
      }),
    ]);

    try {
      await assert.rejects(
        () => sendRequest(sampleMethod, samplePayload),
        (err: Error) => {
          assert.equal(err.message, "HTTP 500");
          assert.equal(err.cause, "Internal Server Error");
          return true;
        },
      );
    } finally {
      restore();
    }
  });

  test("throws on invalid JSON-RPC response shape", async () => {
    const { restore } = mockFetch([jsonResponse({ unexpected: true })]);

    try {
      await assert.rejects(() => sendRequest(sampleMethod, samplePayload), {
        message: "Invalid Transmission response",
      });
    } finally {
      restore();
    }
  });

  test("throws on JSON-RPC error response including Transmission-specific error codes", async () => {
    const rpcError = {
      jsonrpc: "2.0",
      id: 1,
      error: { code: 1, message: "invalid or corrupt torrent file" },
    };
    const { restore } = mockFetch([jsonResponse(rpcError)]);

    try {
      await assert.rejects(
        () => sendRequest(sampleMethod, samplePayload),
        (err: Error) => {
          assert.equal(err.message, "Transmission API error");
          assert.deepEqual(err.cause, rpcError.error);
          return true;
        },
      );
    } finally {
      restore();
    }
  });
});

describe("addTorrent", () => {
  test("sends magnet link as filename and returns torrent_added result", async () => {
    const torrentAdded = {
      torrent_added: {
        id: 42,
        name: "Big Buck Bunny",
        hash_string: "abcdef1234567890",
      },
    };
    const { calls, restore } = mockFetch([
      jsonResponse({ jsonrpc: "2.0", id: 1, result: torrentAdded }),
    ]);

    try {
      const magnet = "magnet:?xt=urn:btih:abcdef1234567890";
      const res = await addTorrent(magnet);

      assert.deepEqual(res, torrentAdded);
      assert.equal(calls.length, 1);

      const reqBody = JSON.parse(calls[0]!.body!);
      assert.equal(reqBody.jsonrpc, "2.0");
      assert.equal(typeof reqBody.id, "number");
      assert.equal(reqBody.method, "torrent_add");
      assert.deepEqual(reqBody.params, { filename: magnet });
    } finally {
      restore();
    }
  });

  test("sends Uint8Array as base64-encoded metainfo", async () => {
    const torrentAdded = {
      torrent_added: {
        id: 43,
        name: "Sintel",
        hash_string: "1234567890abcdef",
      },
    };
    const { calls, restore } = mockFetch([
      jsonResponse({ jsonrpc: "2.0", id: 2, result: torrentAdded }),
    ]);

    try {
      const bytes = new Uint8Array([100, 56, 58, 97, 110, 110, 111, 117, 110, 99, 101]);
      const res = await addTorrent(bytes);

      assert.deepEqual(res, torrentAdded);
      assert.equal(calls.length, 1);

      const reqBody = JSON.parse(calls[0]!.body!);
      assert.equal(reqBody.method, "torrent_add");
      assert.deepEqual(reqBody.params, { metainfo: bytes.toBase64() });
    } finally {
      restore();
    }
  });

  test("returns torrent_duplicate when torrent already exists", async () => {
    const torrentDuplicate = {
      torrent_duplicate: {
        id: 42,
        name: "Big Buck Bunny",
        hash_string: "abcdef1234567890",
      },
    };
    const { restore } = mockFetch([
      jsonResponse({ jsonrpc: "2.0", id: 3, result: torrentDuplicate }),
    ]);

    try {
      const res = await addTorrent("magnet:?xt=urn:btih:abcdef1234567890");
      assert.deepEqual(res, torrentDuplicate);
    } finally {
      restore();
    }
  });

  test("throws when torrent argument is neither string nor Uint8Array", async () => {
    const { calls, restore } = mockFetch([]);

    try {
      await assert.rejects(
        () => addTorrent(123 as unknown as string),
        {
          message: "Torrent must be either a magnet link or a torrent file",
        },
      );
      assert.equal(calls.length, 0);
    } finally {
      restore();
    }
  });
});
