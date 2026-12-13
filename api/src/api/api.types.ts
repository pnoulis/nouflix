import type { WebSocket } from "ws";

export type MsgId = string | number | undefined;

export type RouteMethod = string;

export type Request<M extends RouteMethod = RouteMethod, P = unknown> = {
  jsonrpc: "2.0";
  id: MsgId;
  method: M;
  params?: P;
};

export type Response<R = unknown> = {
  jsonrpc: "2.0";
  id: MsgId;
  result: R;
};

export type ErrorResponse = {
  jsonrpc: "2.0";
  id: MsgId;
  error: {
    code: ErrCode;
    message: string;
    data?: unknown;
  };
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

export enum ErrCode {
  ParseError = -32700,
  InvalidRequest = -32600,
  MethodNotFound = -32601,
  InvalidParams = -32602,
  InternalError = -32603,
}

export enum ErrMsg {
  ERR_PARSING = "ERR_PARSING",
  ERR_INVALID_REQUEST = "ERR_INVALID_REQUEST",
  ERR_NOT_FOUND = "ERR_NOT_FOUND",
  ERR_INVALID_PARAMS = "ERR_INVALID_PARAMS",
}

export class ApiError extends Error {
  readonly code: number;
  readonly data: unknown;

  constructor(code: ErrCode, message: ErrMsg, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.data = data;
  }
}
