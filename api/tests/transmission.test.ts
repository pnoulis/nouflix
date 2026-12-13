import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import type { RpcRequest } from "nouflix-common";
import { sendRequest } from "../src/torrents/transmission.ts";

const samplePayload: RpcRequest = {
  jsonrpc: "2.0",
  id: 1,
  method: "session-get",
};

type FetchCall = {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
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
      const first = await sendRequest(samplePayload);
      assert.deepEqual(first, {
        jsonrpc: "2.0",
        id: 1,
        result: { version: "4.1.0" },
      });

      const second = await sendRequest(samplePayload);
      assert.deepEqual(second, {
        jsonrpc: "2.0",
        id: 1,
        result: { version: "4.1.0" },
      });

      assert.equal(calls.length, 3);
      assert.equal(calls[0].url, "http://localhost:9092/transmission/rpc");
      assert.equal(calls[0].method, "POST");
      assert.equal(calls[0].headers?.["content-type"], "application/json");
      assert.equal(calls[0].body, JSON.stringify(samplePayload));

      assert.equal(calls[1].headers?.["x-transmission-session-id"], "tok-123");
      assert.equal(calls[2].headers?.["x-transmission-session-id"], "tok-123");
    } finally {
      restore();
    }
  });

  test("throws when 409 response is missing x-transmission-session-id header", async () => {
    const { restore } = mockFetch([
      new Response("409 Conflict", { status: 409 }),
    ]);

    try {
      await assert.rejects(() => sendRequest(samplePayload), {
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
      await assert.rejects(() => sendRequest(samplePayload, 2), {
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
      await assert.rejects(() => sendRequest(samplePayload), (err: Error) => {
        assert.equal(err.message, "HTTP 500");
        assert.equal(err.cause, "Internal Server Error");
        return true;
      });
    } finally {
      restore();
    }
  });

  test("throws on invalid JSON-RPC response shape", async () => {
    const { restore } = mockFetch([jsonResponse({ unexpected: true })]);

    try {
      await assert.rejects(() => sendRequest(samplePayload), {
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
      await assert.rejects(() => sendRequest(samplePayload), (err: Error) => {
        assert.equal(err.message, "Transmission API error");
        assert.deepEqual(err.cause, rpcError);
        return true;
      });
    } finally {
      restore();
    }
  });
});
