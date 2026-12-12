import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import TEST_DATA_OPENSUBS_ENGLISH from "./data/test-data-opensubs.en.json" with { type: "json" };
import TEST_DATA_OPENSUBS_GREEK from "./data/test-data-opensubs.el.json" with { type: "json" };
import MOVIES from "./data/movies.json" with { type: "json" };
import {
  buildSearchUrl,
  searchMovieAgent,
  processSearchResponse,
} from "../src/subtitles/opensubs.ts";
import {
  MovieSearchParam,
  SearchType,
  type Subtitle,
  type SearchResponse,
  type SearchParams,
} from "../src/subtitles/opensubs.types.ts";
import { rankOpenSubs } from "../src/rankings/opensubs.ts";
import { Language } from "../src/misc.types.ts";

const TEST_MOVIE = MOVIES[0]!;

describe("opensubs fixtures", () => {
  for (const [label, fixture] of [
    ["English", TEST_DATA_OPENSUBS_ENGLISH],
    ["Greek", TEST_DATA_OPENSUBS_GREEK],
  ] as const) {
    test(`validates and ranks ${label} subtitles`, () => {
      const result = processSearchResponse(
        fixture as unknown as SearchResponse,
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

describe("opensubs buildSearchUrl", () => {
  test("builds URL with title only", () => {
    const url = buildSearchUrl(SearchType.Movie, Language.en, "  The Matrix  ");

    assert.equal(url.origin, "https://api.opensubtitles.com");
    assert.equal(url.pathname, "/api/v1/subtitles");
    assert.equal(url.searchParams.get("query"), "The Matrix");
    assert.equal(url.searchParams.get("languages"), Language.en);
    assert.equal(url.searchParams.get("type"), SearchType.Movie);
  });

  test("builds URL with search params only and normalizes imdb_id", () => {
    const params: SearchParams<MovieSearchParam> = new Map<
      MovieSearchParam,
      string | number
    >([
      [MovieSearchParam.ImdbId, "tt0120737"],
      [MovieSearchParam.Year, 2001],
    ]);

    const url = buildSearchUrl(SearchType.Movie, Language.el, null, params);

    assert.equal(url.searchParams.get("query"), null);
    assert.equal(url.searchParams.get("imdb_id"), "120737");
    assert.equal(url.searchParams.get("year"), "2001");
    assert.equal(url.searchParams.get("languages"), Language.el);
    assert.equal(url.searchParams.get("type"), SearchType.Movie);
  });

  test("builds URL with title and search params", () => {
    const params: SearchParams<MovieSearchParam> = new Map([
      [MovieSearchParam.Year, 1999],
    ]);

    const url = buildSearchUrl(
      SearchType.Movie,
      Language.en,
      "The Matrix",
      params,
    );

    assert.equal(url.searchParams.get("query"), "The Matrix");
    assert.equal(url.searchParams.get("year"), "1999");
  });

  test("ignores empty or whitespace search param values", () => {
    const params: SearchParams<MovieSearchParam> = new Map<
      MovieSearchParam,
      string | number
    >([
      [MovieSearchParam.ImdbId, "   "],
      [MovieSearchParam.Year, 1999],
    ]);

    const url = buildSearchUrl(SearchType.Movie, Language.en, null, params);

    assert.equal(url.searchParams.get("imdb_id"), null);
    assert.equal(url.searchParams.get("year"), "1999");
  });

  test("throws when neither title nor search params are provided", () => {
    assert.throws(
      () => buildSearchUrl(SearchType.Movie, Language.en, null, new Map()),
      /OpenSubtitles search requires a title or search parameters/,
    );

    assert.throws(
      () =>
        buildSearchUrl(
          SearchType.Movie,
          Language.en,
          "   ",
          new Map([[MovieSearchParam.ImdbId, "tt000"]]),
        ),
      /OpenSubtitles search requires a title or search parameters/,
    );
  });
});

describe("opensubs searchMovieAgent", () => {
  const fakeSub = { id: "1", type: "subtitle" } as Subtitle;

  function makeResponse(data: Subtitle[]): SearchResponse {
    return {
      total_pages: 1,
      total_count: data.length,
      per_page: 50,
      page: 1,
      data,
    };
  }

  function mockFetchSequence(responses: SearchResponse[]) {
    const calls: URLSearchParams[] = [];
    let i = 0;

    const mocked = mock.method(
      globalThis,
      "fetch",
      async (input: string | URL | Request) => {
        const url = input instanceof URL ? input : new URL(String(input));
        calls.push(url.searchParams);
        const body = responses[i++] ?? makeResponse([]);
        return new Response(JSON.stringify(body), { status: 200 });
      },
    );

    return { calls, restore: () => mocked.mock.restore() };
  }

  test("returns immediately when IMDb ID search succeeds", async () => {
    const { calls, restore } = mockFetchSequence([makeResponse([fakeSub])]);
    try {
      const res = await searchMovieAgent({
        title: "The Matrix",
        imdbId: "tt0133093",
        year: 1999,
        language: Language.en,
      });

      assert.deepEqual(res.data, [fakeSub]);
      assert.equal(calls.length, 1);
      assert.equal(calls[0]!.get("imdb_id"), "133093");
      assert.equal(calls[0]!.get("query"), null);
    } finally {
      restore();
    }
  });

  test("falls back to title + year when IMDb ID returns no results", async () => {
    const { calls, restore } = mockFetchSequence([
      makeResponse([]),
      makeResponse([fakeSub]),
    ]);
    try {
      const res = await searchMovieAgent({
        title: "The Matrix",
        imdbId: "tt0133093",
        year: 1999,
        language: Language.en,
      });

      assert.deepEqual(res.data, [fakeSub]);
      assert.equal(calls.length, 2);
      assert.equal(calls[0]!.get("imdb_id"), "133093");
      assert.equal(calls[1]!.get("query"), "The Matrix");
      assert.equal(calls[1]!.get("year"), "1999");
    } finally {
      restore();
    }
  });

  test("falls back to title only when IMDb ID and title + year return no results", async () => {
    const { calls, restore } = mockFetchSequence([
      makeResponse([]),
      makeResponse([]),
      makeResponse([fakeSub]),
    ]);
    try {
      const res = await searchMovieAgent({
        title: "The Matrix",
        imdbId: "tt0133093",
        year: 1999,
        language: Language.en,
      });

      assert.deepEqual(res.data, [fakeSub]);
      assert.equal(calls.length, 3);
      assert.equal(calls[0]!.get("imdb_id"), "133093");
      assert.equal(calls[1]!.get("query"), "The Matrix");
      assert.equal(calls[1]!.get("year"), "1999");
      assert.equal(calls[2]!.get("query"), "The Matrix");
      assert.equal(calls[2]!.get("year"), null);
    } finally {
      restore();
    }
  });
});

describe("opensubs live search", () => {
  test(`searchMovieAgent returns valid results for ${TEST_MOVIE.title}`, async () => {
    const res = await searchMovieAgent({
      ...TEST_MOVIE,
      language: Language.en,
    });

    const processed = processSearchResponse(res);
    assert.equal(processed.errors.length, 0, "expected no validation errors");
    assert.ok(processed.data.length > 0, "expected at least one subtitle");
  });
});
