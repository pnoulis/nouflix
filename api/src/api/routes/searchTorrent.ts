import { type Context, ApiError, ErrCode, ErrMsg } from "../api.types.ts";
import {
  type MovieQuery,
  validateMovieQuery,
} from "../../torrents/movie.ts";
import { searchMovieAgent } from "../../indexers/prowlarr.ts";

export async function searchTorrent(ctx: Context) {
  const result = validateMovieQuery(ctx.req.params);
  if (!result.success) {
    throw new ApiError(
      ErrCode.InvalidParams,
      ErrMsg.ERR_INVALID_PARAMS,
      result,
    );
  }

  const movieQuery: MovieQuery = result.data;
  if (!(movieQuery.title?.trim() || movieQuery.imdbId?.trim())) {
    throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
      message: "Title or imdbId must be provided",
    });
  }

  const torrents = await searchMovieAgent(movieQuery);
  return { data: torrents };
}
