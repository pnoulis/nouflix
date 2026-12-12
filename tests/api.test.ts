import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import type { Request, Response } from "../src/api/api.types.ts";

const TEST_PORT = process.env.NOUFLIX_API_PORT || "8081";
const NOUFLIX_API_URI = `ws://localhost:${TEST_PORT}`;

function sendRequest<R = unknown>(req: Request): Promise<Response<R>> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(NOUFLIX_API_URI);

    ws.addEventListener("open", () => {
      ws.send(JSON.stringify(req));
    });

    ws.addEventListener("message", (event) => {
      const data = JSON.parse(String(event.data)) as Response<R>;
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
      env: { ...process.env, NOUFLIX_API_PORT: TEST_PORT },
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
});
