import typia from "typia";
import type { Language } from "./language.ts";
import { buildMovieQuery, type MovieQuery } from "./movie.ts";

export type SubtitleQuery = MovieQuery & {
  language: Language;
};

export const validateSubtitleQuery: (
  input: unknown,
) => typia.IValidation<SubtitleQuery> = typia.createValidate<SubtitleQuery>();

export function buildSubtitleQuery(input: {
  title?: string | null | undefined;
  imdbId?: string | null | undefined;
  year?: number | null | undefined;
  language: Language;
}): SubtitleQuery {
  return { ...buildMovieQuery(input), language: input.language };
}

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

export type SubtitleAttrs = {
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

export type Subtitle = {
  id: string;
  type: string;
  attributes: SubtitleAttrs;
};

export type SubtitleSearchResponse = {
  total_pages: number;
  total_count: number;
  per_page: number;
  page: number;
  data: Subtitle[];
};

export type SubtitleSearchResult = {
  data: SubtitleSearchResponse;
};

export type SubtitleDownloadParams = {
  file_id: number;
  imdbId?: string;
  language?: Language;
  file_name?: string;
};

export const validateSubtitleDownloadParams: (
  input: unknown,
) => typia.IValidation<SubtitleDownloadParams> =
  typia.createValidate<SubtitleDownloadParams>();

export type SubtitleDownloadResult = {
  file_id: number;
  file_name: string;
  remaining?: number;
  message?: string;
};
