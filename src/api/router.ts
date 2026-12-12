import {
  type Context,
  type Next,
  ApiError,
  ErrCode,
  ErrMsg,
} from "./api.types.ts";

export async function router(ctx: Context, next: Next) {
  let result: unknown;

  switch (ctx.req.method) {
    case "ping":
      result = "pong";
      break;
    case "torrent.search":
    case "subtitle.search":
    default:
      throw new ApiError(ErrCode.MethodNotFound, ErrMsg.ERR_NOT_FOUND, {
        method: ctx.req.method,
      });
  }

  ctx.res = {
    jsonrpc: "2.0",
    id: ctx.req.id,
    result,
  };

  await next();
}
