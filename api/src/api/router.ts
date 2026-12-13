import {
  type Context,
  type Next,
  ApiError,
  ErrCode,
  ErrMsg,
} from "./api.types.ts";
import { searchTorrent } from "./routes/searchTorrent.ts";
import { searchSubtitle } from "./routes/searchSubtitle.ts";
import { downloadTorrent } from "./routes/downloadTorrent.ts";
import { downloadSubtitle } from "./routes/downloadSubtitle.ts";
import { listTorrents } from "./routes/listTorrents.ts";
import {
  subscribeTorrentProgress,
  unsubscribeTorrentProgress,
} from "./routes/subscribeTorrentProgress.ts";

export async function router(ctx: Context, next: Next) {
  let result: unknown;

  switch (ctx.req.method) {
    case "ping":
      result = "pong";
      break;
    case "torrent.search":
      result = await searchTorrent(ctx);
      break;
    case "torrent.download":
      result = await downloadTorrent(ctx);
      break;
    case "torrent.list":
      result = await listTorrents(ctx);
      break;
    case "subtitle.search":
      result = await searchSubtitle(ctx);
      break;
    case "subtitle.download":
      result = await downloadSubtitle(ctx);
      break;
    case "torrent.subscribe":
      result = await subscribeTorrentProgress(ctx);
      break;
    case "torrent.unsubscribe":
      result = await unsubscribeTorrentProgress(ctx);
      break;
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
