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
