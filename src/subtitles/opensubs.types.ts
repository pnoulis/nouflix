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

export type Subtitle = {
  id: string;
  type: string;
  attributes: Attrs;
};

export type Uploader = {
  uploader_id?: number | null;
  name?: string;
  rank?: string;
};

export type SubtitleFile = {
  file_id: number;
  cd_number?: number;
  file_name: string;
};

export type FeatureDetails = {
  feature_id: number;
  feature_type: string;
  year?: number;
  title: string;
  movie_name: string;
  imdb_id: number;
  tmdb_id?: number;
};

export type Attrs = {
  subtitle_id: string;
  language: string;
  download_count: number;
  new_download_count: number;
  hearing_impaired?: boolean;
  hd?: boolean;
  fps?: number;
  votes?: number;
  points?: number;
  ratings?: number;
  from_trusted: boolean;
  foreign_parts_only: boolean;
  ai_translated: boolean;
  machine_translated: boolean;
  upload_date: string;
  release?: string;
  comments?: string | null;
  legacy_subtitle_id?: number;
  uploader?: Uploader;
  feature_details: FeatureDetails;
  url: string;
  related_links?: Record<string, unknown>[];
  files: SubtitleFile[];
};

export type SearchResponse = {
  total_pages: number;
  total_count: number;
  per_page: number;
  page: number;
  data: Subtitle[];
};
