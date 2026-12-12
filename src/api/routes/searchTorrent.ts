import { type Context, ApiError, ErrCode, ErrMsg } from "../api.types.ts";
import { type MovieQuery, validateMovieQuery } from "../../movie.ts";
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
  if (!movieQuery.title.trim()) {
    throw new ApiError(ErrCode.InvalidParams, ErrMsg.ERR_INVALID_PARAMS, {
      message: "title must not be empty",
    });
  }

  const torrents = await searchMovieAgent(movieQuery);
  return { data: torrents };
}
