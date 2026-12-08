import URL from "node:url";

const PROWLARR_API_KEY: string = "7657b4a37e2d44a0993a07e38f6b2b3e";
const PROWLARR_URI: string = "http://localhost:9696";

//wiki.servarr.com/en/prowlarr/search

export type DownloadProtocol = "unknown" | "usenet" | "torrent";

export enum Category {
  Movie = 2000,
  Audio = 3000,
  TV = 5000,
}

export type IndexerCategory = {
  id: number;
  name: string | null;
  subCategories: IndexerCategory[] | null;
};

export enum MovieSearchParam {
  q,
  imdbId,
  tmdbId,
  imdbTitle,
  imdbYear,
  traktId,
  genre,
  doubanId,
  year,
}

export type ProwlarrSearchResult = {
  id: number;
  guid: string | null;
  age: number;
  ageHours: number;
  ageMinutes: number;
  size: number;
  files: number | null;
  grabs: number | null;
  indexerId: number;
  indexer: string | null;
  subGroup: string | null;
  releaseHash: string | null;
  title: string | null;
  sortTitle: string | null;
  imdbId: number;
  tmdbId: number;
  tvdbId: number;
  tvMazeId: number;
  publishDate: string;
  commentUrl: string | null;
  downloadUrl: string | null;
  infoUrl: string | null;
  posterUrl: string | null;
  indexerFlags: string[] | null;
  categories: IndexerCategory[] | null;
  magnetUrl: string | null;
  infoHash: string | null;
  seeders: number | null;
  leechers: number | null;
  protocol: DownloadProtocol;
  readonly fileName: string | null;
  downloadClientId: number | null;
};

export async function searchProwlarr(
  query: string,
  key?: MovieSearchParam,
): Promise<ProwlarrSearchResult[]> {
  const url: URL = new URL.URL("/api/v1/search", PROWLARR_URI);

  switch (key) {
    case MovieSearchParam.imdbId:
      url.searchParams.set("query", `{ImdbId:${query}}`);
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
