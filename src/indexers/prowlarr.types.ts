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
