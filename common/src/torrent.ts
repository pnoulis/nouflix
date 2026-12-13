import typia from "typia";
import type { Language } from "./language.ts";

export type DownloadProtocol = "unknown" | "usenet" | "torrent";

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

export type TorrentSearchResponse = Torrent[];

export type TorrentSearchResult = {
  data: TorrentSearchResponse;
};

export type DownloadSelectionParams = {
  title?: string;
  imdbId?: string;
  magnetUrl?: string;
  downloadUrl?: string;
  subtitleUrl?: string;
  subtitleFileId?: number;
  subtitleLanguage?: Language;
};

const SPEED_UNITS = ["B", "KB", "MB", "GB"] as const;
export type SpeedUnit = (typeof SPEED_UNITS)[number];

export type FormattedSpeed = {
  speed: number;
  unit: SpeedUnit;
};

export function formatSpeed(bytesPerSec: number): FormattedSpeed {
  if (bytesPerSec <= 0) return { speed: 0, unit: SPEED_UNITS[0] };

  let value = bytesPerSec;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < SPEED_UNITS.length - 1) {
    value /= 1024;
    unitIndex++;
  }

  const speed =
    unitIndex === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return { speed, unit: SPEED_UNITS[unitIndex]! };
}

export const TorrentStatus = {
  Stopped: 0,
  QueuedForVerification: 1,
  Verifying: 2,
  QueuedForDownload: 3,
  Downloading: 4,
  QueuedForSeeding: 5,
  Seeding: 6,
} as const;
export type TorrentStatus = (typeof TorrentStatus)[keyof typeof TorrentStatus];

export type StreamStatus = "ready" | "preparing" | "failed" | "unavailable";

export type TorrentProgress = {
  id: number;
  name: string;
  status: TorrentStatus;
  percent_done: number;
  rate_download: number;
  eta: number;
  total_size: number;
  stream_status?: StreamStatus;
};

export type TorrentDownloadParams = {
  magnetUrl?: string;
  downloadUrl?: string;
  imdbId?: string;
};

export const validateTorrentDownloadParams: (
  input: unknown,
) => typia.IValidation<TorrentDownloadParams> =
  typia.createValidate<TorrentDownloadParams>();

export type TorrentDownloadResult = {
  id: number;
  name: string;
  hash_string: string;
  duplicate: boolean;
};

export type TorrentListFilter = "all" | "downloading" | "completed";

export type TorrentListParams = {
  filter?: TorrentListFilter;
};

export const validateTorrentListParams: (
  input: unknown,
) => typia.IValidation<TorrentListParams> =
  typia.createValidate<TorrentListParams>();

export type TorrentListResult = {
  data: TorrentProgress[];
};

export function toPercent(ratio: number, decimals = 1): number {
  const clamped = Math.min(Math.max(ratio, 0), 1);
  const factor = 10 ** decimals;
  return Math.round(clamped * 100 * factor) / factor;
}
