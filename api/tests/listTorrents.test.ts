import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import type { WebSocket } from "ws";
import { TorrentStatus } from "nouflix-common";
import { ApiError, ErrCode, type Context } from "../src/api/api.types.ts";
import { listTorrents } from "../src/api/routes/listTorrents.ts";

function makeCtx(params?: unknown): Context {
  return {
    ws: {} as WebSocket,
    req:
      params !== undefined
        ? { jsonrpc: "2.0", id: 1, method: "torrent.list", params }
        : { jsonrpc: "2.0", id: 1, method: "torrent.list" },
    state: {},
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const sampleTorrents = [
  {
    id: 1,
    name: "Downloading Movie",
    status: TorrentStatus.Downloading,
    percent_done: 0.42,
    rate_download: 131072,
    eta: 120,
    total_size: 1024 * 1024 * 700,
  },
  {
    id: 2,
    name: "Seeding Movie",
    status: TorrentStatus.Seeding,
    percent_done: 1,
    rate_download: 0,
    eta: -1,
    total_size: 1024 * 1024 * 1500,
  },
  {
    id: 3,
    name: "Finished Stopped Movie",
    status: TorrentStatus.Stopped,
    percent_done: 1,
    rate_download: 0,
    eta: -1,
    total_size: 1024 * 1024 * 900,
  },
];

describe("listTorrents route", () => {
  test("returns completed, downloading, or all torrents with stream_status", async () => {
    const original = globalThis.fetch;
    mock.method(globalThis, "fetch", async () =>
      jsonResponse({
        jsonrpc: "2.0",
        id: 1,
        result: { torrents: sampleTorrents },
      }),
    );

    const statusById: Record<number, "ready" | "preparing" | undefined> = {
      2: "ready",
      3: undefined,
    };
    let syncCalls = 0;
    const stubPreparer = {
      getStatus: (id: number) => statusById[id],
      syncCompleted: async () => {
        syncCalls++;
      },
    };

    try {
      const completed = await listTorrents(
        makeCtx({ filter: "completed" }),
        stubPreparer,
      );
      assert.deepEqual(completed, {
        data: [
          { ...sampleTorrents[1]!, stream_status: "ready" },
          { ...sampleTorrents[2]!, stream_status: "preparing" },
        ],
      });
      assert.equal(syncCalls, 1);

      const downloading = await listTorrents(
        makeCtx({ filter: "downloading" }),
        stubPreparer,
      );
      assert.deepEqual(downloading, { data: [sampleTorrents[0]] });

      const all = await listTorrents(makeCtx(), stubPreparer);
      assert.deepEqual(all, {
        data: [
          sampleTorrents[0]!,
          { ...sampleTorrents[1]!, stream_status: "ready" },
          { ...sampleTorrents[2]!, stream_status: "preparing" },
        ],
      });
    } finally {
      globalThis.fetch = original;
    }
  });

  test("rejects unknown filter values", async () => {
    await assert.rejects(
      () => listTorrents(makeCtx({ filter: "paused" })),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, ErrCode.InvalidParams);
        return true;
      },
    );
  });
});
