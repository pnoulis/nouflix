import { type Context, ApiError, ErrCode, ErrMsg } from "../api.types.ts";
import {
  TorrentStatus,
  type TorrentListFilter,
  type TorrentListResult,
  validateTorrentListParams,
} from "nouflix-common";
import { getTorrentsState } from "../../torrents/transmission.ts";

export async function listTorrents(ctx: Context): Promise<TorrentListResult> {
  let filter: TorrentListFilter = "all";

  if (ctx.req.params !== undefined) {
    const result = validateTorrentListParams(ctx.req.params);
    if (!result.success) {
      throw new ApiError(
        ErrCode.InvalidParams,
        ErrMsg.ERR_INVALID_PARAMS,
        result,
      );
    }
    filter = result.data.filter || "all";
  }

  const state = await getTorrentsState();

  const torrents =
    filter === "completed"
      ? state.torrents.filter((torrent) => torrent.percent_done >= 1)
      : filter === "downloading"
        ? state.torrents.filter(
            (torrent) => torrent.status === TorrentStatus.Downloading,
          )
        : state.torrents;

  return { data: torrents };
}
