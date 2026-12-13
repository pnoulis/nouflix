import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  ErrCode,
  Language,
  buildMovieQuery,
  buildSubtitleQuery,
} from "nouflix-common";
import {
  NouflixRpcClient,
  RpcError,
  getHttpBaseUrl,
  type ConnectionStatus,
  type WebSocketLike,
} from "../src/rpc.ts";

class MockWebSocket implements WebSocketLike {
  readyState = 0;
  readonly sent: string[] = [];
  private readonly handlers = new Map<string, Array<(ev?: unknown) => void>>();

  addEventListener(
    type: "open" | "close" | "error",
    listener: () => void,
  ): void;
  addEventListener(
    type: "message",
    listener: (event: { data: unknown }) => void,
  ): void;
  addEventListener(
    type: string,
    listener: ((event: { data: unknown }) => void) | (() => void),
  ): void {
    const list = this.handlers.get(type) ?? [];
    list.push(listener as (ev?: unknown) => void);
    this.handlers.set(type, list);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
    this.emit("close");
  }

  open(): void {
    this.readyState = 1;
    this.emit("open");
  }

  receive(payload: unknown): void {
    this.emit("message", { data: JSON.stringify(payload) });
  }

  private emit(type: string, ev?: unknown): void {
    for (const fn of this.handlers.get(type) ?? []) fn(ev);
  }
}

function createTestClient() {
  const socket = new MockWebSocket();
  const client = new NouflixRpcClient({
    url: "ws://test:8080",
    createSocket: () => socket,
    reconnectDelayMs: 0,
    defaultTimeoutMs: 500,
  });
  return { socket, client };
}

describe("api.types query builders", () => {
  test("buildMovieQuery omits null, empty, and NaN fields", () => {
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

describe("NouflixRpcClient", () => {
  test("correlates out-of-order responses by request id", async () => {
    const { socket, client } = createTestClient();
    const statuses: ConnectionStatus[] = [];
    client.subscribe((s) => statuses.push(s));
    socket.open();

    const p1 = client.call<string>("ping");
    const p2 = client.call<{ ok: boolean }>("torrent.search", {
      title: "Dune",
    });
    await Promise.resolve();

    const req1 = JSON.parse(socket.sent[0] ?? "{}") as { id: number };
    const req2 = JSON.parse(socket.sent[1] ?? "{}") as { id: number };

    socket.receive({ jsonrpc: "2.0", id: req2.id, result: { ok: true } });
    socket.receive({ jsonrpc: "2.0", id: req1.id, result: "pong" });

    assert.equal(await p1, "pong");
    assert.deepEqual(await p2, { ok: true });
    assert.deepEqual(statuses, ["connecting", "connected"]);
    client.close();
  });

  test("propagates JSON-RPC error responses as RpcError", async () => {
    const { socket, client } = createTestClient();
    socket.open();

    const promise = client.call("torrent.download", { magnetUrl: "magnet:?" });
    await Promise.resolve();
    const req = JSON.parse(socket.sent[0] ?? "{}") as { id: number };

    socket.receive({
      jsonrpc: "2.0",
      id: req.id,
      error: {
        code: ErrCode.MethodNotFound,
        message: "ERR_NOT_FOUND",
        data: { method: "torrent.download" },
      },
    });

    await assert.rejects(promise, (err: unknown) => {
      assert.ok(err instanceof RpcError);
      assert.equal(err.code, ErrCode.MethodNotFound);
      assert.equal(err.message, "ERR_NOT_FOUND");
      return true;
    });
    client.close();
  });

  test("rejects pending requests when socket closes", async () => {
    const { socket, client } = createTestClient();
    socket.open();

    const promise = client.call("torrent.search", { title: "Inception" });
    await Promise.resolve();
    socket.close();

    await assert.rejects(promise, RpcError);
    assert.equal(client.getStatus(), "offline");
  });

  test("rejects with timeout when no response arrives", async () => {
    const { socket, client } = createTestClient();
    socket.open();

    await assert.rejects(
      client.call("torrent.search", { title: "Slow" }, 25),
      /timed out/i,
    );
    client.close();
  });

  test("reconnects cleanly after close (React StrictMode remount)", async () => {
    const sockets: MockWebSocket[] = [];
    const client = new NouflixRpcClient({
      url: "ws://test:8080",
      autoConnect: false,
      createSocket: () => {
        const s = new MockWebSocket();
        sockets.push(s);
        return s;
      },
      reconnectDelayMs: 0,
      defaultTimeoutMs: 500,
    });

    client.reconnect();
    client.close();
    assert.equal(client.getStatus(), "offline");

    client.reconnect();
    sockets.at(-1)?.open();
    assert.equal(client.getStatus(), "connected");
    client.close();
  });

  test("dispatches server JSON-RPC notifications and supports unsubscribe", () => {
    const { socket, client } = createTestClient();
    socket.open();

    const received: unknown[] = [];
    const off = client.onNotification("torrents.progress", (params) => {
      received.push(params);
    });

    const payload = {
      data: [
        {
          id: 1,
          name: "Dune",
          status: 4,
          percent_done: 0.5,
          rate_download: 131072,
          eta: 30,
          total_size: 1000,
        },
      ],
    };

    socket.receive({
      jsonrpc: "2.0",
      method: "torrents.progress",
      params: payload,
    });
    assert.deepEqual(received, [payload]);

    off();
    socket.receive({
      jsonrpc: "2.0",
      method: "torrents.progress",
      params: { data: [] },
    });
    assert.equal(received.length, 1);

    // Malformed payloads should not throw
    socket.receive(null);
    client.close();
  });

  test("derives HTTP stream URLs from ws:// and wss:// endpoints", () => {
    assert.equal(getHttpBaseUrl("ws://localhost:8080/"), "http://localhost:8080");
    assert.equal(
      getHttpBaseUrl("wss://nouflix.example/ws/"),
      "https://nouflix.example/ws",
    );

    const { client } = createTestClient();
    assert.equal(client.getHttpUrl("/stream/42"), "http://test:8080/stream/42");
    assert.equal(client.getHttpUrl("stream/42"), "http://test:8080/stream/42");
    client.close();
  });
});
