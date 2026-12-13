import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { WebSocket } from "ws";
import type { Context } from "../src/api/api.types.ts";
import { TorrentStatus } from "../src/torrents/transmission.types.ts";
import {
  subscribeTorrentProgress,
  unsubscribeTorrentProgress,
} from "../src/api/routes/subscribeTorrentProgress.ts";

class FakeWebSocket extends EventEmitter {
  readonly OPEN = 1;
  readyState = 1;
  sent: string[] = [];

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
    this.emit("close");
  }
}

function makeCtx(ws: FakeWebSocket, method = "torrent.subscribe"): Context {
  return {
    ws: ws as unknown as WebSocket,
    req: { jsonrpc: "2.0", id: 1, method },
    state: {},
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockFetch(handler: () => Response | Promise<Response>) {
  let callCount = 0;
  const original = globalThis.fetch;

  mock.method(globalThis, "fetch", async () => {
    callCount++;
    return handler();
  });

  return {
    get callCount() {
      return callCount;
    },
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

async function flushMicrotasks() {
  await new Promise((resolve) => setImmediate(resolve));
}

describe("subscribeTorrentProgress", () => {
  test("pushes only downloading torrents on each poll tick", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });

    const torrents = [
      {
        id: 1,
        name: "Big Buck Bunny",
        percent_done: 0.5,
        rate_download: 131072,
        eta: 10,
        total_size: 104857600,
        status: TorrentStatus.Downloading,
      },
      {
        id: 2,
        name: "Sintel",
        percent_done: 1,
        rate_download: 0,
        eta: -1,
        total_size: 52428800,
        status: TorrentStatus.Seeding,
      },
      {
        id: 3,
        name: "Tears of Steel",
        percent_done: 0.2,
        rate_download: 0,
        eta: -1,
        total_size: 209715200,
        status: TorrentStatus.Stopped,
      },
    ];

    const fetched = mockFetch(() =>
      jsonResponse({ jsonrpc: "2.0", id: 1, result: { torrents } }),
    );
    const ws = new FakeWebSocket();

    try {
      const res = await subscribeTorrentProgress(makeCtx(ws));
      assert.deepEqual(res, {
        success: true,
        data: "subscribed to torrents.progress",
      });

      t.mock.timers.tick(2000);
      await flushMicrotasks();

      assert.equal(fetched.callCount, 1);
      assert.equal(ws.sent.length, 1);
      assert.deepEqual(JSON.parse(ws.sent[0]!), {
        jsonrpc: "2.0",
        method: "torrents.progress",
        params: {
          data: [torrents[0]],
        },
      });
    } finally {
      await unsubscribeTorrentProgress(makeCtx(ws, "torrents.unsubscribe"));
      fetched.restore();
    }
  });

  test("stops polling after last subscriber unsubscribes", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });

    const fetched = mockFetch(() =>
      jsonResponse({ jsonrpc: "2.0", id: 1, result: { torrents: [] } }),
    );
    const ws = new FakeWebSocket();

    try {
      await subscribeTorrentProgress(makeCtx(ws));

      t.mock.timers.tick(2000);
      await flushMicrotasks();
      assert.equal(fetched.callCount, 1);

      const unsub = await unsubscribeTorrentProgress(
        makeCtx(ws, "torrents.unsubscribe"),
      );
      assert.deepEqual(unsub, {
        success: true,
        data: "unsubscribed from torrents.progress",
      });

      t.mock.timers.tick(6000);
      await flushMicrotasks();
      assert.equal(fetched.callCount, 1);
    } finally {
      fetched.restore();
    }
  });

  test("auto-unsubscribes and stops polling when socket closes", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });

    const fetched = mockFetch(() =>
      jsonResponse({ jsonrpc: "2.0", id: 1, result: { torrents: [] } }),
    );
    const ws = new FakeWebSocket();

    try {
      await subscribeTorrentProgress(makeCtx(ws));
      ws.close();

      t.mock.timers.tick(4000);
      await flushMicrotasks();
      assert.equal(fetched.callCount, 0);
    } finally {
      fetched.restore();
    }
  });

  test("subscribing twice does not duplicate close listeners or messages", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });

    const fetched = mockFetch(() =>
      jsonResponse({ jsonrpc: "2.0", id: 1, result: { torrents: [] } }),
    );
    const ws = new FakeWebSocket();

    try {
      await subscribeTorrentProgress(makeCtx(ws));
      await subscribeTorrentProgress(makeCtx(ws));

      assert.equal(ws.listenerCount("close"), 1);

      t.mock.timers.tick(2000);
      await flushMicrotasks();
      assert.equal(ws.sent.length, 1);
    } finally {
      await unsubscribeTorrentProgress(makeCtx(ws, "torrents.unsubscribe"));
      fetched.restore();
    }
  });

  test("recovers when a poll tick fails and continues polling", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const origError = console.error;
    console.error = () => {};

    let attempt = 0;
    const fetched = mockFetch(() => {
      attempt++;
      if (attempt === 1) {
        return new Response("Service Unavailable", { status: 503 });
      }
      return jsonResponse({ jsonrpc: "2.0", id: 1, result: { torrents: [] } });
    });
    const ws = new FakeWebSocket();

    try {
      await subscribeTorrentProgress(makeCtx(ws));

      t.mock.timers.tick(2000);
      await flushMicrotasks();
      assert.equal(ws.sent.length, 0);

      t.mock.timers.tick(2000);
      await flushMicrotasks();
      assert.equal(ws.sent.length, 1);
    } finally {
      await unsubscribeTorrentProgress(makeCtx(ws, "torrents.unsubscribe"));
      fetched.restore();
      console.error = origError;
    }
  });
});
