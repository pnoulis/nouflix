export const ErrCode = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
} as const;
export type ErrCode = (typeof ErrCode)[keyof typeof ErrCode];

export const Language = { en: "en", el: "el" } as const;
export type Language = (typeof Language)[keyof typeof Language];

export type MsgId = string | number;

export type RpcRequest<P = unknown> = {
  jsonrpc: "2.0";
  id: MsgId;
  method: string;
  params?: P;
};

export type RpcResponse<R = unknown> = {
  jsonrpc: "2.0";
  id?: MsgId;
  result: R;
};

export type RpcErrorResponse = {
  jsonrpc: "2.0";
  id?: MsgId;
  error: { code: number; message: string; data?: unknown };
};

export type MovieQuery = { title?: string; imdbId?: string; year?: number };
export type SubtitleQuery = MovieQuery & { language: Language };

export type Torrent = {
  id: number;
  guid: string | null;
  age: number;
  size: number;
  grabs: number | null;
  indexer: string | null;
  title: string | null;
  imdbId: number;
  publishDate: string;
  downloadUrl: string | null;
  infoUrl: string | null;
  magnetUrl: string | null;
  infoHash: string | null;
  seeders: number | null;
  leechers: number | null;
  protocol: "unknown" | "usenet" | "torrent";
  fileName: string | null;
};

export type TorrentSearchResult = { data: Torrent[] };

export type SubtitleFile = {
  file_id: number;
  cd_number?: number;
  file_name: string;
};

export type SubtitleAttrs = {
  subtitle_id: string;
  language: string;
  download_count: number;
  hearing_impaired?: boolean;
  hd?: boolean;
  fps?: number;
  ratings?: number;
  from_trusted: boolean;
  foreign_parts_only: boolean;
  ai_translated: boolean;
  machine_translated: boolean;
  upload_date: string;
  release?: string;
  url: string;
  files: SubtitleFile[];
};

export type Subtitle = {
  id: string;
  type: string;
  attributes: SubtitleAttrs;
};

export type OpenSubsSearchResponse = {
  total_pages: number;
  total_count: number;
  per_page: number;
  page: number;
  data: Subtitle[];
};

export type SubtitleSearchResult = { data: OpenSubsSearchResponse };

export type DownloadSelectionParams = {
  title?: string;
  imdbId?: string;
  magnetUrl?: string;
  downloadUrl?: string;
  subtitleUrl?: string;
  subtitleFileId?: number;
  subtitleLanguage?: Language;
};

export function buildMovieQuery(input: {
  title?: string | null | undefined;
  imdbId?: string | null | undefined;
  year?: number | null | undefined;
}): MovieQuery {
  const query: MovieQuery = {};
  const title = input.title?.trim();
  const imdbId = input.imdbId?.trim();
  if (title) query.title = title;
  if (imdbId) query.imdbId = imdbId;
  if (typeof input.year === "number" && Number.isFinite(input.year)) {
    query.year = Math.trunc(input.year);
  }
  return query;
}

export function buildSubtitleQuery(input: {
  title?: string | null | undefined;
  imdbId?: string | null | undefined;
  year?: number | null | undefined;
  language: Language;
}): SubtitleQuery {
  return { ...buildMovieQuery(input), language: input.language };
}
