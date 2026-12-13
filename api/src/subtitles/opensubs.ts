import fs from "node:fs/promises";
import path from "node:path";
import { URL } from "node:url";
import typia, { type IValidation } from "typia";
import {
  type DownloadResponse,
  type Subtitle,
  type SearchResponse,
  type SearchParams,
  SearchType,
  MovieSearchParam,
} from "./opensubs.types.ts";
import type {
  Language,
  SubtitleDownloadResult,
  SubtitleQuery,
} from "nouflix-common";

// https://opensubtitles.stoplight.io/docs/opensubtitles-api/e3750fd63a100-getting-started

const OPENSUBS_NAME: string = process.env.OPENSUBS_NAME || "opensubtitles.com";
if (!process.env.OPENSUBS_HTTP_URI) {
  throw new Error("Missing required environment variable OPENSUBS_HTTP_URI");
}
const OPENSUBS_HTTP_URI: string = process.env.OPENSUBS_HTTP_URI;
if (!process.env.SECRET_OPENSUBS_API_KEY) {
  throw new Error(
    "Missing required environment variable SECRET_OPENSUBS_API_KEY",
  );
}
const SECRET_OPENSUBS_API_KEY: string = process.env.SECRET_OPENSUBS_API_KEY;
const OPENSUBS_USER_AGENT: string =
  process.env.OPENSUBS_USER_AGENT || "nouflixdev v0.0.1";

export const validateSubtitle: (input: unknown) => typia.IValidation<Subtitle> =
  typia.createValidate<Subtitle>();

export function buildSearchUrl<P extends string>(
  searchType: SearchType,
  language: Language,
  title?: string | null,
  params?: SearchParams<P>,
): URL {
  const url = new URL("/api/v1/subtitles", OPENSUBS_HTTP_URI);
  let hasCriteria = false;

  if (title?.trim()) {
    url.searchParams.set("query", title.trim());
    hasCriteria = true;
  }

  if (params) {
    for (const [k, v] of params) {
      let value = String(v).trim();
      if (k === MovieSearchParam.ImdbId) {
        value = value.replace(/^tt0*/i, "");
      }
      if (!value) continue;
      url.searchParams.set(k, value);
      hasCriteria = true;
    }
  }

  if (!hasCriteria) {
    throw new Error(
      "OpenSubtitles search requires a title or search parameters",
    );
  }

  url.searchParams.set("languages", language);
  url.searchParams.set("type", searchType);

  return url;
}

export async function searchMovie(
  language: Language,
  title?: string | null,
  params?: SearchParams<MovieSearchParam>,
): Promise<SearchResponse> {
  const url = buildSearchUrl(SearchType.Movie, language, title, params);

  const res = await fetch(url, {
    method: "GET",
    headers: {
      ["api-key"]: SECRET_OPENSUBS_API_KEY,
      ["content-type"]: "application/json",
      ["user-agent"]: OPENSUBS_USER_AGENT,
      ["redirect"]: "follow",
    },
  });

  if (!res.ok) {
    throw new Error("[WARNING] OpenSubtitles search failed", { cause: res });
  }

  return (await res.json()) as SearchResponse;
}

export async function searchMovieAgent(
  query: SubtitleQuery,
): Promise<SearchResponse> {
  let res: SearchResponse;
  const searchParams: SearchParams<MovieSearchParam> = new Map();

  // 1. Try ImdbId first
  if (query.imdbId?.trim()) {
    searchParams.set(MovieSearchParam.ImdbId, query.imdbId);
    res = await searchMovie(query.language, null, searchParams);
    if (res.data.length > 0 || !query.title?.trim()) return res;
  }

  // 2. Try title + year
  if (query.title?.trim() && query.year) {
    searchParams.clear();
    searchParams.set(MovieSearchParam.Year, query.year);
    res = await searchMovie(query.language, query.title, searchParams);
    if (res.data.length > 0) return res;
  }

  // 3. Fallback to title only
  return await searchMovie(query.language, query.title);
}

export function processSearchResponse(res: SearchResponse): {
  data: Subtitle[];
  errors: { data: Subtitle | undefined; errors: IValidation.IError[] }[];
} {
  const validationResult = typia.validate<Omit<SearchResponse, "data">>(res);

  if (!validationResult.success)
    throw new Error(
      `[WARNING] Invalid ${OPENSUBS_NAME} search response schema`,
      { cause: validationResult },
    );

  if (res.total_count === 0) {
    throw new Error(
      `[WARNING] No matching subtitles found in ${OPENSUBS_NAME}`,
    );
  }

  const data: Subtitle[] = [];
  const errors: { data: Subtitle | undefined; errors: IValidation.IError[] }[] =
    [];

  for (let i = 0; i < res.data.length; i++) {
    const result = validateSubtitle(res.data[i]);
    result.success
      ? data.push(result.data)
      : errors.push({ data: res.data[i], errors: result.errors });
  }

  return { data, errors };
}

const IMDB_ID_RE = /^tt\d+$/i;

export function normalizeImdbId(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (!IMDB_ID_RE.test(trimmed)) {
    throw new Error(`Invalid imdbId format: "${raw}"`);
  }
  return trimmed.toLowerCase();
}

export function sanitizeSubtitleFileName(
  rawName: string,
  fallbackId: number,
  language?: Language,
): string {
  const base = path
    .basename(rawName.replace(/\\/g, "/"))
    .replace(/[\0<>:"/\\|?*]/g, "_")
    .trim();

  let name = base && base !== "." && base !== ".." ? base : `subtitle-${fallbackId}.srt`;

  if (!name.toLowerCase().endsWith(".srt")) {
    name = `${name}.srt`;
  }

  if (language) {
    const langSuffix = `.${language}.srt`;
    if (!name.toLowerCase().endsWith(langSuffix.toLowerCase())) {
      name = `${name.slice(0, -4)}${langSuffix}`;
    }
  }

  return name;
}

export async function requestSubtitleDownload(
  fileId: number,
): Promise<DownloadResponse> {
  const url = new URL("/api/v1/download", OPENSUBS_HTTP_URI);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      ["api-key"]: SECRET_OPENSUBS_API_KEY,
      ["content-type"]: "application/json",
      ["accept"]: "application/json",
      ["user-agent"]: OPENSUBS_USER_AGENT,
    },
    body: JSON.stringify({ file_id: fileId, sub_format: "srt" }),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { message?: unknown };
      if (typeof errBody?.message === "string" && errBody.message.trim()) {
        detail = errBody.message.trim();
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(`OpenSubtitles download failed: ${detail}`, { cause: res });
  }

  const data = (await res.json()) as Partial<DownloadResponse>;
  if (typeof data?.link !== "string" || !data.link.trim()) {
    throw new Error("OpenSubtitles download response missing link", {
      cause: data,
    });
  }

  return data as DownloadResponse;
}

export async function downloadSubtitleFile(
  fileId: number,
  options?: {
    imdbId?: string;
    language?: Language;
    fileName?: string;
    downloadsDir?: string;
  },
): Promise<SubtitleDownloadResult> {
  const imdbId = normalizeImdbId(options?.imdbId);
  const downloadInfo = await requestSubtitleDownload(fileId);

  const fileRes = await fetch(downloadInfo.link, {
    method: "GET",
    headers: { ["user-agent"]: OPENSUBS_USER_AGENT },
  });

  if (!fileRes.ok) {
    throw new Error(`Failed to fetch subtitle file (HTTP ${fileRes.status})`, {
      cause: fileRes,
    });
  }

  const content = new Uint8Array(await fileRes.arrayBuffer());

  const downloadsRoot = path.resolve(
    options?.downloadsDir ??
      process.env.DOWNLOADS_DIR ??
      path.resolve(process.cwd(), "var/downloads"),
  );
  const targetDir = imdbId
    ? path.join(downloadsRoot, "complete", imdbId)
    : path.join(downloadsRoot, "subtitles");

  const savedFileName = sanitizeSubtitleFileName(
    downloadInfo.file_name || options?.fileName || "",
    fileId,
    options?.language,
  );
  const destPath = path.resolve(targetDir, savedFileName);
  const resolvedTargetDir = path.resolve(targetDir);

  if (!destPath.startsWith(`${resolvedTargetDir}${path.sep}`)) {
    throw new Error(`Resolved subtitle path "${destPath}" escapes target dir`);
  }

  await fs.mkdir(resolvedTargetDir, { recursive: true });
  const stagedPath = `${destPath}.part`;
  try {
    await fs.writeFile(stagedPath, content);
    await fs.rename(stagedPath, destPath);
  } catch (err) {
    await fs.rm(stagedPath, { force: true }).catch(() => {});
    throw err;
  }

  return {
    file_id: fileId,
    file_name: savedFileName,
    ...(typeof downloadInfo.remaining === "number"
      ? { remaining: downloadInfo.remaining }
      : {}),
    ...(typeof downloadInfo.message === "string" && downloadInfo.message
      ? { message: downloadInfo.message }
      : {}),
  };
}
