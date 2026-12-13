export type {
  DownloadProtocol,
  IndexerCategory,
  Torrent,
  TorrentSearchResponse as SearchResponse,
} from "nouflix-common";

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
