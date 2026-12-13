import { type Context, ApiError, ErrCode, ErrMsg } from "../api.types.ts";
import {
  TorrentStatus,
  type StreamStatus,
  type TorrentListFilter,
  type TorrentListResult,
  validateTorrentListParams,
} from "nouflix-common";
import { mediaPreparer } from "../../media/preparer.ts";
import { getTorrentsState } from "../../torrents/transmission.ts";

type StreamStatusProvider = {
  getStatus(torrentId: number): StreamStatus | undefined;
  syncCompleted(): Promise<void>;
};

export async function listTorrents(
  ctx: Context,
  preparer: StreamStatusProvider = mediaPreparer,
): Promise<TorrentListResult> {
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
    filter = result.data.filter ?? "all";
  }

  const state = await getTorrentsState();

  const filtered =
    filter === "completed"
      ? state.torrents.filter((torrent) => torrent.percent_done >= 1)
      : filter === "downloading"
        ? state.torrents.filter(
            (torrent) => torrent.status === TorrentStatus.Downloading,
          )
        : state.torrents;

  let needsSync = false;
  const torrents = filtered.map((torrent) => {
    if (torrent.percent_done < 1) return torrent;
    const status = preparer.getStatus(torrent.id);
    if (!status) needsSync = true;
    return {
      ...torrent,
      stream_status: status ?? ("preparing" as const),
    };
  });

  if (needsSync) {
    void preparer.syncCompleted();
  }

  return { data: torrents };
}
