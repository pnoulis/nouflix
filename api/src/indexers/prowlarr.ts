import { URL } from "node:url";
import {
  type SearchResponse,
  type SearchParams,
  SearchType,
  SearchCategory,
  MovieSearchParam,
} from "./prowlarr.types.ts";
import { type MovieQuery } from "../torrents/movie.ts";
import { capitalize } from "../misc.ts";

const PROWLARR_API_KEY: string = "7657b4a37e2d44a0993a07e38f6b2b3e";
const PROWLARR_URI: string = "http://localhost:9696";

// https://wiki.servarr.com/en/prowlarr/search

export function buildSearchUrl<P extends string>(
  category: SearchCategory,
  searchType: SearchType,
  title?: string | null,
  params?: SearchParams<P>,
): URL {
  const url = new URL("/api/v1/search", PROWLARR_URI);

  const query: string[] = [];

  if (title?.trim()) query.push(title.trim());

  if (params) {
    if (searchType === SearchType.Basic)
      throw new Error("Basic search does not support search parameters");

    for (const [k, v] of params) {
      const value = String(v).trim();
      if (!value) continue;
      query.push(`{${capitalize(k)}:${value}}`);
    }
  }

  url.searchParams.set("query", query.join(" ").trim());

  if (!url.searchParams.get("query"))
    throw new Error("Prowlarr search requires a title or search parameters");

  url.searchParams.set("type", searchType);
  url.searchParams.set("categories", category.toString());

  return url;
}

export async function searchMovie(
  title?: string | null,
  params?: SearchParams<MovieSearchParam>,
): Promise<SearchResponse> {
  const url = buildSearchUrl(
    SearchCategory.Movie,
    SearchType.Movie,
    title,
    params,
  );

  const res = await fetch(url, {
    headers: { "X-Api-Key": PROWLARR_API_KEY },
  });

  if (!res.ok) {
    throw new Error("Prowlarr search failed", { cause: res });
  }

  return (await res.json()) as SearchResponse;
}

export async function searchMovieAgent(
  query: MovieQuery,
): Promise<SearchResponse> {
  let res: SearchResponse;
  const searchParams: SearchParams<MovieSearchParam> = new Map();

  // 1. Try ImdbId first
  if (query.imdbId?.trim()) {
    searchParams.set(MovieSearchParam.ImdbId, query.imdbId);
    res = await searchMovie(null, searchParams);
    if (res.length > 0 || !query.title?.trim()) return res;
  }

  // 2. Try title + year
  if (query.title?.trim() && query.year) {
    searchParams.clear();
    searchParams.set(MovieSearchParam.Year, query.year);
    res = await searchMovie(query.title, searchParams);
    if (res.length > 0) return res;
  }

  // 3. Fallback to title only
  if (query.title?.trim()) {
    return await searchMovie(query.title);
  }

  return [];
}
