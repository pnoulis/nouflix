import URL from "node:url";
import typia, { type IValidation } from "typia";
import type { OpenSub, OpenSubSearchResponse } from "./opensubs.types.ts";
import type { TLanguage } from "../constants.ts";

// https://opensubtitles.stoplight.io/docs/opensubtitles-api/e3750fd63a100-getting-started

const OPENSUBS_NAME: string = "opensubtitles.com";
const OPENSUBS_API_URI: string = "https://api.opensubtitles.com";
const OPENSUBS_API_KEY: string = "Fcs699igKPQR6IDezICEHAKTFYYONTle";

export const validateOpenSub: (input: unknown) => typia.IValidation<OpenSub> =
  typia.createValidate<OpenSub>();

export async function searchOpenSubs(
  imdbId: string,
  language: TLanguage,
  year: number,
): Promise<OpenSubSearchResponse | Error> {
  const url = new URL.URL("/api/v1/subtitles", OPENSUBS_API_URI);

  url.searchParams.set("imdb_id", imdbId);
  url.searchParams.set("languages", language);
  url.searchParams.set("type", "movie");
  url.searchParams.set("year", year.toString());

  console.log(url);

  const res = await fetch(url, {
    method: "GET",
    headers: {
      ["api-key"]: OPENSUBS_API_KEY,
      ["content-type"]: "application/json",
      ["user-agent"]: "nouflixdev v0.0.1",
      ["redirect"]: "follow",
    },
  });

  if (!res.ok) {
    throw new Error("[WARNING] OpenSubtitles search failed", { cause: res });
  }

  return (await res.json()) as OpenSubSearchResponse;
}

export function processOpenSubSearchResponse(res: OpenSubSearchResponse): {
  data: OpenSub[];
  errors: { data: OpenSub | undefined; errors: IValidation.IError[] }[];
} {
  const validationResult =
    typia.validate<Omit<OpenSubSearchResponse, "data">>(res);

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

  const data: OpenSub[] = [];
  const errors: { data: OpenSub | undefined; errors: IValidation.IError[] }[] =
    [];

  for (let i = 0; i < res.data.length; i++) {
    const result = validateOpenSub(res.data[i]);
    result.success
      ? data.push(result.data)
      : errors.push({ data: res.data[i], errors: result.errors });
  }

  return { data, errors };
}
