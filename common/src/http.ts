export const REDIRECT_STATUS = {
  MOVED_PERMANENTLY: 301,
  FOUND: 302,
  SEE_OTHER: 303,
  TEMPORARY_REDIRECT: 307,
  PERMANENT_REDIRECT: 308,
} as const;
export type REDIRECT_STATUS =
  (typeof REDIRECT_STATUS)[keyof typeof REDIRECT_STATUS];

const REDIRECT_STATUS_SET = new Set<number>(Object.values(REDIRECT_STATUS));

export function isRedirectStatus(status: number): status is REDIRECT_STATUS {
  return REDIRECT_STATUS_SET.has(status);
}

export async function resolveResponseBody<T = unknown>(
  res: Response,
): Promise<T | string | Uint8Array> {
  const contentType = res.headers.get("content-type")?.toLowerCase() || "";

  if (contentType.includes("json")) {
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      return text;
    }
  }

  if (
    contentType.startsWith("text/") ||
    contentType.includes("xml") ||
    contentType.includes("javascript")
  ) {
    return await res.text();
  }

  return new Uint8Array(await res.arrayBuffer());
}
