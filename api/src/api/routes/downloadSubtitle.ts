import { type Context, ApiError, ErrCode, ErrMsg } from "../api.types.ts";
import {
  type SubtitleDownloadResult,
  validateSubtitleDownloadParams,
} from "nouflix-common";
import {
  downloadSubtitleFile,
  normalizeImdbId,
} from "../../subtitles/opensubs.ts";

export async function downloadSubtitle(
  ctx: Context,
): Promise<SubtitleDownloadResult> {
  const result = validateSubtitleDownloadParams(ctx.req.params);
  if (!result.success) {
    throw new ApiError(
      ErrCode.InvalidParams,
      ErrMsg.ERR_INVALID_PARAMS,
      result,
    );
  }

  const { file_id, imdbId, language, file_name } = result.data;
  if (!Number.isSafeInteger(file_id) || file_id <= 0) {
    throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
      message: "file_id must be a positive integer",
    });
  }

  let normalizedImdbId: string | null;
  try {
    normalizedImdbId = normalizeImdbId(imdbId);
  } catch (err) {
    throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
      message: err instanceof Error ? err.message : "Invalid imdbId format",
    });
  }

  return downloadSubtitleFile(file_id, {
    ...(normalizedImdbId ? { imdbId: normalizedImdbId } : {}),
    ...(language ? { language } : {}),
    ...(file_name ? { fileName: file_name } : {}),
  });
}
