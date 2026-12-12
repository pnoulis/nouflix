export type OpenSub = {
  id: string;
  type: string;
  attributes: OpenSubAttrs;
};

export type OpenSubUploader = {
  uploader_id?: number | null;
  name?: string;
  rank?: string;
};

export type OpenSubFile = {
  file_id: number;
  cd_number?: number;
  file_name: string;
};

export type OpenSubFeatureDetails = {
  feature_id: number;
  feature_type: string;
  year?: number;
  title: string;
  movie_name: string;
  imdb_id: number;
  tmdb_id?: number;
};

export type OpenSubAttrs = {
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
  uploader?: OpenSubUploader;
  feature_details: OpenSubFeatureDetails;
  url: string;
  related_links?: Record<string, unknown>[];
  files: OpenSubFile[];
};

export type OpenSubSearchResponse = {
  total_pages: number;
  total_count: number;
  per_page: number;
  page: number;
  data: OpenSub[];
};
