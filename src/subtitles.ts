import URL from "node:url";

// https://opensubtitles.stoplight.io/docs/opensubtitles-api/e3750fd63a100-getting-started

const OPENSUBS_API_URI: string = "https://api.opensubtitles.com";
const OPENSUBS_API_KEY: string = "Fcs699igKPQR6IDezICEHAKTFYYONTle";
const SUBDL_API_URI: string = "https://api.subdl.com/api/v1/subtitles";

export interface SubtitleUploader {
  uploader_id?: number;
  name?: string;
  rank?: string;
}

export interface SubtitleFeatureDetails {
  feature_id: number;
  feature_type: string;
  year?: number;
  title: string;
  movie_name: string;
  imdb_id: number;
  tmdb_id?: number;
}

export interface SubtitleFile {
  file_id: number;
  cd_number?: number;
  file_name: string;
}

export interface SubtitleAttributes {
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
  comments?: string;
  legacy_subtitle_id?: number;
  uploader?: SubtitleUploader;
  feature_details: SubtitleFeatureDetails;
  url: string;
  related_links?: Record<string, unknown>[];
  files: SubtitleFile[];
}

export interface Subtitle {
  id: string;
  type: string;
  attributes: SubtitleAttributes;
}
export async function searchOpenSubs(imdbId: string): Promise<any> {
  const url = new URL.URL("/api/v1/subtitles", OPENSUBS_API_URI);

  url.searchParams.set("imdb_id", imdbId.toString());
  url.searchParams.set("languages", "en,el");
  url.searchParams.set("type", "movie");

  const fetchConfig = {
    method: "GET",
    headers: {
      "api-key": OPENSUBS_API_KEY,
      "content-type": "application/json",
      "user-agent": "nouflixdev v0.0.1",
      redirect: "follow",
    },
  };

  const res = await fetch(url, fetchConfig);

  if (!res.ok) {
    throw new Error("OpenSubtitles search failed", { cause: res });
  }

  return await res.json();
}

export function sortByThanks(ar: any[]) {
  // Descending (highest first)
  return ar.toSorted((a, b) => b.attributes.thanks - a.attributes.thanks);
}

export function sortByDownloadCount(ar: any[]): any[] {
  // Descending (highest first)
  return ar.toSorted(
    (a, b) => b.attributes.download_count - a.attributes.download_count,
  );
}
