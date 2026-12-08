import URL from "node:url";

// https://opensubtitles.stoplight.io/docs/opensubtitles-api/e3750fd63a100-getting-started

const OPENSUBS_API_URI: string = "https://api.opensubtitles.com";
const OPENSUBS_API_KEY: string = "Fcs699igKPQR6IDezICEHAKTFYYONTle";
const SUBDL_API_URI: string = "https://api.subdl.com/api/v1/subtitles";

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
