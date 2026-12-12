import URL from "node:url";
import {
  Category,
  MovieSearchParam,
  type ProwlarrSearchResult,
} from "./prowlarr.types.ts";

const PROWLARR_API_KEY: string = "7657b4a37e2d44a0993a07e38f6b2b3e";
const PROWLARR_URI: string = "http://localhost:9696";

//wiki.servarr.com/en/prowlarr/search

export async function searchProwlarr(
  query: string,
  key?: MovieSearchParam,
): Promise<ProwlarrSearchResult[]> {
  const url: URL = new URL.URL("/api/v1/search", PROWLARR_URI);

  switch (key) {
    case MovieSearchParam.imdbId:
      url.searchParams.set("query", `{imdbid:${query}}`);
      break;
    case MovieSearchParam.q:
    // fall through
    default:
      url.searchParams.set("query", query);
  }

  url.searchParams.set("type", "movie");
  url.searchParams.set("categories", Category.Movie.toString());

  const res = await fetch(url, {
    headers: { "X-Api-Key": PROWLARR_API_KEY },
  });

  if (!res.ok) {
    throw new Error("Prowlarr search failed", { cause: res });
  }

  return (await res.json()) as ProwlarrSearchResult[];
}
