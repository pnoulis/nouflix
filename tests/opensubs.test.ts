import { describe, test } from "node:test";
import assert from "node:assert/strict";
import TEST_DATA_OPENSUBS_ENGLISH from "./data/test-data-opensubs.en.json" with { type: "json" };
import TEST_DATA_OPENSUBS_GREEK from "./data/test-data-opensubs.el.json" with { type: "json" };
import MOVIES from "./data/movies.json" with { type: "json" };
import {
  searchOpenSubs,
  processOpenSubSearchResponse,
} from "../src/subtitles/opensubs.ts";
import type { OpenSubSearchResponse } from "../src/subtitles/opensubs.types.ts";
import { rankOpenSubs } from "../src/rankings/opensubs.ts";
import { ELanguage } from "../src/constants.ts";

const TEST_MOVIE = MOVIES[0]!;
const TEST_MOVIE_IMDBID = TEST_MOVIE.imdbid.replace(/^tt0*/, "");
const TEST_MOVIE_YEAR = 2001;

describe("opensubs fixtures", () => {
  for (const [label, fixture] of [
    ["English", TEST_DATA_OPENSUBS_ENGLISH],
    ["Greek", TEST_DATA_OPENSUBS_GREEK],
  ] as const) {
    test(`validates and ranks ${label} subtitles`, () => {
      const result = processOpenSubSearchResponse(
        fixture as unknown as OpenSubSearchResponse,
      );

      assert.equal(
        result.errors.length,
        0,
        `expected no validation errors for ${label}`,
      );
      assert.ok(result.data.length > 0, `expected ${label} subtitles`);

      const ranked = rankOpenSubs(result.data);
      assert.equal(ranked.length, result.data.length);

      for (let i = 1; i < ranked.length; i++) {
        assert.ok(
          ranked[i - 1]!.score >= ranked[i]!.score,
          "expected ranked results in descending score order",
        );
      }
    });
  }
});

describe("opensubs live search", () => {
  test(`searchOpenSubs returns valid results for ${TEST_MOVIE.title}`, async () => {
    const res = await searchOpenSubs(
      TEST_MOVIE_IMDBID,
      ELanguage.en,
      TEST_MOVIE_YEAR,
    );
    assert.ok(!(res instanceof Error), "expected response, not Error");

    const processed = processOpenSubSearchResponse(res);
    assert.equal(processed.errors.length, 0, "expected no validation errors");
    assert.ok(processed.data.length > 0, "expected at least one subtitle");
  });
});
