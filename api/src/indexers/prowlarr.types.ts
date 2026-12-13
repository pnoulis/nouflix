export type DownloadProtocol = "unknown" | "usenet" | "torrent";

export const SearchCategory = {
  Movie: 2000,
  Audio: 3000,
  TV: 5000,
} as const;

export type SearchCategory =
  (typeof SearchCategory)[keyof typeof SearchCategory];

export const SearchType = {
  Basic: "search", // Basic text query, does not support qualifiers
  TV: "tvsearch", // supports TVSearchParam
  Movie: "movie", // supports MovieSearchParam
  Music: "music", // supports MusicSearchParam
  Book: "book", // supports BookSearchParam
} as const;

export type SearchType = (typeof SearchType)[keyof typeof SearchType];

export const MovieSearchParam = {
  ImdbId: "ImdbId",
  TmdbId: "TmdbId",
  ImdbTitle: "ImdbTitle",
  ImdbYear: "ImdbYear",
  TraktId: "TraktId",
  Genre: "Genre",
  DoubanId: "DoubanId",
  Year: "Year",
} as const;

export type MovieSearchParam =
  (typeof MovieSearchParam)[keyof typeof MovieSearchParam];

export type SearchParams<P extends string> = Map<P, string | number>;

export type IndexerCategory = {
  id: number;
  name: string | null;
  subCategories: IndexerCategory[] | null;
};

export type Torrent = {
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

export type SearchResponse = Torrent[];
