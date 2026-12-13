import { type Context, ApiError, ErrCode, ErrMsg } from "../api.types.ts";
import {
  validateSubtitleQuery,
  type SubtitleQuery,
} from "../../subtitles/subtitle.ts";
import { searchMovieAgent } from "../../subtitles/opensubs.ts";

export async function searchSubtitle(ctx: Context) {
  const result = validateSubtitleQuery(ctx.req.params);
  if (!result.success) {
    throw new ApiError(
      ErrCode.InvalidParams,
      ErrMsg.ERR_INVALID_PARAMS,
      result,
    );
  }

  const subtitleQuery: SubtitleQuery = result.data;
  if (!(subtitleQuery.title?.trim() || subtitleQuery.imdbId?.trim())) {
    throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
      message: "Title or imdbId must be provided",
    });
  }

  const subtitles = await searchMovieAgent(subtitleQuery);
  return { data: subtitles };
}
