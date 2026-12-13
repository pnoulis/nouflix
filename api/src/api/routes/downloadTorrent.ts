import path from "node:path";
import { type Context, ApiError, ErrCode, ErrMsg } from "../api.types.ts";
import {
  type TorrentDownloadResult,
  validateTorrentDownloadParams,
} from "nouflix-common";
import { resolveTorrent } from "../../indexers/prowlarr.ts";
import { addTorrent } from "../../torrents/transmission.ts";

const IMDB_ID_RE = /^tt\d+$/i;

export async function downloadTorrent(
  ctx: Context,
): Promise<TorrentDownloadResult> {
  const result = validateTorrentDownloadParams(ctx.req.params);
  if (!result.success) {
    throw new ApiError(
      ErrCode.InvalidParams,
      ErrMsg.ERR_INVALID_PARAMS,
      result,
    );
  }

  const downloadUrl = result.data.downloadUrl?.trim() || "";
  const magnetUrl = result.data.magnetUrl?.trim() || "";
  if (!downloadUrl && !magnetUrl) {
    throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
      message: "Either downloadUrl or magnetUrl must be provided",
    });
  }

  const rawImdbId = result.data.imdbId?.trim();
  let downloadDir: string | undefined;
  if (rawImdbId) {
    if (!IMDB_ID_RE.test(rawImdbId)) {
      throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
        message: "Invalid imdbId format",
      });
    }
    const transmissionRoot =
      process.env.TRANSMISSION_DOWNLOAD_DIR || "/downloads";
    downloadDir = path.posix.join(
      transmissionRoot,
      "complete",
      rawImdbId.toLowerCase(),
    );
  }

  const resolved = await resolveTorrent({ downloadUrl, magnetUrl });

  if (!resolved) {
    throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
      message: "Unable to resolve torrent URL",
    });
  }

  const added = await addTorrent(resolved, downloadDir);

  if ("torrent_duplicate" in added) {
    return { ...added.torrent_duplicate, duplicate: true };
  }

  return { ...added.torrent_added, duplicate: false };
}
