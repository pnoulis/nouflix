export type {
  Subtitle,
  Uploader,
  SubtitleFile,
  FeatureDetails,
  SubtitleAttrs as Attrs,
  SubtitleSearchResponse as SearchResponse,
} from "nouflix-common";

export const SearchType = {
  Movie: "movie",
  Episode: "episode",
  All: "all",
} as const;

export type SearchType = (typeof SearchType)[keyof typeof SearchType];

export const MovieSearchParam = {
  ImdbId: "imdb_id",
  TmdbId: "tmdb_id",
  Year: "year",
} as const;

export type MovieSearchParam =
  (typeof MovieSearchParam)[keyof typeof MovieSearchParam];

export type SearchParams<P extends string> = Map<P, string | number>;

export type DownloadResponse = {
  link: string;
  file_name: string;
  requests: number;
  remaining: number;
  message: string;
  reset_time: string;
  reset_time_utc: string;
};
