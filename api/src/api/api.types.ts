import type { WebSocket } from "ws";
import {
  ErrCode,
  ErrMsg,
  type MsgId,
  type RouteMethod,
  type RpcRequest as Request,
  type RpcResponseSuccess as Response,
  type RpcResponseError,
} from "nouflix-common";

export type ErrorResponse = RpcResponseError<ErrCode>;

export {
  ErrCode,
  ErrMsg,
  type MsgId,
  type RouteMethod,
  type Request,
  type Response,
};

export type Context<P = unknown> = {
  ws: WebSocket;
  req: Request<RouteMethod, P>;
  res?: Response;
  state: Record<string, unknown>;
};

export type Next = () => Promise<unknown> | unknown;

export type Middleware = (
  ctx: Context,
  next: Next,
) => Promise<unknown> | unknown;

export type Handler<P = unknown, R = unknown> = (
  params: P,
  ctx: Context<P>,
) => Promise<R> | R;

export type Route = {
  method: RouteMethod;
  handler: Handler<unknown, unknown>;
};

export class ApiError extends Error {
  readonly code: ErrCode;
  readonly data: unknown;

  constructor(code: ErrCode, message: ErrMsg, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.data = data;
  }
}
