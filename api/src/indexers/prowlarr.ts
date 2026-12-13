// https://wiki.servarr.com/en/prowlarr/search
// https://prowlarr.com/docs/api/
import { URL } from "node:url";
import assert from "node:assert/strict";
import {
  type SearchResponse,
  type SearchParams,
  SearchType,
  SearchCategory,
  MovieSearchParam,
} from "./prowlarr.types.ts";
import {
  capitalize,
  type MovieQuery,
  resolveResponseBody,
  isRedirectStatus,
} from "nouflix-common";

assert(
  process.env.SECRET_PROWLARR_API_KEY,
  "Missing required environment variable SECRET_PROWLARR_API_KEY",
);
const SECRET_PROWLARR_API_KEY: string = process.env.SECRET_PROWLARR_API_KEY;

assert(
  process.env.PROWLARR_HTTP_URI,
  "Missing required environment variable PROWLARR_HTTP_URI",
);
const PROWLARR_HTTP_URI: string = process.env.PROWLARR_HTTP_URI;

export function buildSearchUrl<P extends string>(
  category: SearchCategory,
  searchType: SearchType,
  title?: string | null,
  params?: SearchParams<P>,
): URL {
  const url = new URL("/api/v1/search", PROWLARR_HTTP_URI);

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
    headers: { "X-Api-Key": SECRET_PROWLARR_API_KEY },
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

export async function resolveTorrent(torrentEntry: {
  downloadUrl?: string | null;
  magnetUrl?: string | null;
}): Promise<string | Uint8Array> {
  let torrent: string | Uint8Array = "";

  if (torrentEntry.downloadUrl) {
    // 1. Try to resolve into a torrent file or magnet
    torrent = await followTorrent(
      new URL(PROWLARR_HTTP_URI),
      new URL(torrentEntry.downloadUrl),
    );
  } else if (torrentEntry.magnetUrl) {
    // 2. Fallback to magnet url
    torrent = torrentEntry.magnetUrl;
  }

  return torrent;
}

async function followTorrent(
  prowlarr: URL,
  magnet: URL,
  tries = 5,
): Promise<Uint8Array | string> {
  if (tries <= 0) {
    throw new Error("Too many redirects while following torrent");
  }

  const headers = new Headers();
  if (prowlarr.origin === magnet.origin) {
    headers.set("x-api-key", SECRET_PROWLARR_API_KEY);
  }

  const res = await fetch(magnet, { redirect: "manual", headers });
  const status = res.status;

  if (isRedirectStatus(status)) {
    // Redirected
    const location = res.headers.get("location");

    // free the underlying resource (otherwise it lingers until garbage collected)
    await res.body?.cancel();

    if (!location) {
      throw new Error("Missing location header in redirect");
    }

    // resolved to a magnet URL
    if (location.startsWith("magnet:")) return location;

    return followTorrent(prowlarr, new URL(location, magnet), tries - 1);
  }

  const body = await resolveResponseBody(res);

  if (!res.ok) {
    throw new Error(`HTTP ${status}`, {
      cause: { status, body },
    });
  }

  if (body instanceof Uint8Array) return body;

  throw new Error("Torrent is not binary encoded", { cause: body });
}
