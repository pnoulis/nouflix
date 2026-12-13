import type { RawData, WebSocket } from "ws";
import startServer from "./server.ts";
import { compose } from "./compose.ts";
import { randomUUID } from "node:crypto";
import { router } from "./router.ts";
import { parseRaw } from "./misc.ts";
import {
  type Context,
  type Response,
  type ErrorResponse,
  ApiError,
  ErrCode,
} from "./api.types.ts";
import { createStreamHandler } from "./stream.ts";
import { mediaPreparer } from "../media/preparer.ts";

const { wss } = startServer(undefined, undefined, {
  onRequest: createStreamHandler(mediaPreparer),
  onShutdown: () => mediaPreparer.stop(),
});
mediaPreparer.start();
const runner = compose([router]);

wss.on("connection", (ws: WebSocket) => {
  ws.on("message", async (raw: RawData) => {
    const X_REQUEST_ID: string = randomUUID();
    const tReq: number = Date.now();
    let ctx: Context | undefined;
    let payload: Response | ErrorResponse | undefined;
    let error: Error | undefined;

    try {
      const req = parseRaw(raw);
      ctx = { ws, req, state: {} };
      await runner(ctx);
      payload = ctx.res;
    } catch (err) {
      error = err instanceof Error ? err : new Error(String(err));
      payload = {
        jsonrpc: "2.0",
        id: ctx?.req.id,
        error:
          err instanceof ApiError
            ? { code: err.code, message: err.message, data: err.data }
            : { code: ErrCode.InternalError, message: error.message },
      };
    } finally {
      console[error ? "error" : "log"](`${X_REQUEST_ID}:${tReq}`, ctx?.req);

      if (payload) {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify(payload));
        } else {
          console.warn(
            `${X_REQUEST_ID}: Dropped response (readyState=${ws.readyState})`,
          );
        }
      }

      const tRes = Date.now();
      console[error ? "error" : "log"](
        `${X_REQUEST_ID}:${tRes}`,
        error ?? payload,
      );
    }
  });
});
