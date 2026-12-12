import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSearchUrl,
  searchMovieAgent,
} from "../src/indexers/prowlarr.ts";
import {
  MovieSearchParam,
  SearchCategory,
  SearchType,
  type SearchParams,
  type SearchResponse,
  type Torrent,
} from "../src/indexers/prowlarr.types.ts";

describe("buildSearchUrl", () => {
  test("builds URL with title only", () => {
    const url = buildSearchUrl(
      SearchCategory.Movie,
      SearchType.Basic,
      "  The Matrix  ",
    );

    assert.equal(url.origin, "http://localhost:9696");
    assert.equal(url.pathname, "/api/v1/search");
    assert.equal(url.searchParams.get("query"), "The Matrix");
    assert.equal(url.searchParams.get("type"), SearchType.Basic);
    assert.equal(
      url.searchParams.get("categories"),
      SearchCategory.Movie.toString(),
    );
  });

  test("builds URL with search params only", () => {
    const params: SearchParams<MovieSearchParam> = new Map<
      MovieSearchParam,
      string | number
    >([
      [MovieSearchParam.ImdbId, "tt0133093"],
      [MovieSearchParam.Year, 1999],
    ]);

    const url = buildSearchUrl(
      SearchCategory.Movie,
      SearchType.Movie,
      null,
      params,
    );

    assert.equal(
      url.searchParams.get("query"),
      "{ImdbId:tt0133093} {Year:1999}",
    );
    assert.equal(url.searchParams.get("type"), SearchType.Movie);
    assert.equal(
      url.searchParams.get("categories"),
      SearchCategory.Movie.toString(),
    );
  });

  test("builds URL with title and search params", () => {
    const params: SearchParams<MovieSearchParam> = new Map([
      [MovieSearchParam.ImdbId, "tt0133093"],
    ]);

    const url = buildSearchUrl(
      SearchCategory.Movie,
      SearchType.Movie,
      "The Matrix",
      params,
    );

    assert.equal(
      url.searchParams.get("query"),
      "The Matrix {ImdbId:tt0133093}",
    );
    assert.equal(url.searchParams.get("type"), SearchType.Movie);
    assert.equal(
      url.searchParams.get("categories"),
      SearchCategory.Movie.toString(),
    );
  });

  test("ignores empty or whitespace search param values", () => {
    const params: SearchParams<MovieSearchParam> = new Map<
      MovieSearchParam,
      string | number
    >([
      [MovieSearchParam.ImdbId, "   "],
      [MovieSearchParam.Year, 1999],
    ]);

    const url = buildSearchUrl(
      SearchCategory.Movie,
      SearchType.Movie,
      null,
      params,
    );

    assert.equal(url.searchParams.get("query"), "{Year:1999}");
  });

  test("throws when SearchType.Basic is used with search params", () => {
    const params: SearchParams<MovieSearchParam> = new Map([
      [MovieSearchParam.ImdbId, "tt0133093"],
    ]);

    assert.throws(
      () =>
        buildSearchUrl(
          SearchCategory.Movie,
          SearchType.Basic,
          "The Matrix",
          params,
        ),
      /Basic search does not support search parameters/,
    );
  });

  test("throws when neither title nor search params are provided", () => {
    assert.throws(
      () =>
        buildSearchUrl(SearchCategory.Movie, SearchType.Movie, null, new Map()),
      /Prowlarr search requires a title or search parameters/,
    );

    assert.throws(
      () =>
        buildSearchUrl(
          SearchCategory.Movie,
          SearchType.Movie,
          "   ",
          new Map([[MovieSearchParam.ImdbId, "   "]]),
        ),
      /Prowlarr search requires a title or search parameters/,
    );
  });
});

describe("searchMovieAgent", () => {
  const fakeResult = { id: 1, title: "The Matrix" } as Torrent;

  function mockFetchSequence(responses: SearchResponse[]) {
    const queries: string[] = [];
    let call = 0;

    const mocked = mock.method(
      globalThis,
      "fetch",
      async (input: string | URL | Request) => {
        const url = input instanceof URL ? input : new URL(String(input));
        queries.push(url.searchParams.get("query") ?? "");
        const body = responses[call++] ?? [];
        return new Response(JSON.stringify(body), { status: 200 });
      },
    );

    return { queries, restore: () => mocked.mock.restore() };
  }

  test("returns immediately when IMDb ID search succeeds", async () => {
    const { queries, restore } = mockFetchSequence([[fakeResult]]);
    try {
      const results = await searchMovieAgent({
        title: "The Matrix",
        imdbId: "tt0133093",
        year: 1999,
      });

      assert.deepEqual(results, [fakeResult]);
      assert.deepEqual(queries, ["{ImdbId:tt0133093}"]);
    } finally {
      restore();
    }
  });

  test("falls back to title + year when IMDb ID returns no results", async () => {
    const { queries, restore } = mockFetchSequence([[], [fakeResult]]);
    try {
      const results = await searchMovieAgent({
        title: "The Matrix",
        imdbId: "tt0133093",
        year: 1999,
      });

      assert.deepEqual(results, [fakeResult]);
      assert.deepEqual(queries, ["{ImdbId:tt0133093}", "The Matrix {Year:1999}"]);
    } finally {
      restore();
    }
  });

  test("falls back to title only when IMDb ID and title + year return no results", async () => {
    const { queries, restore } = mockFetchSequence([[], [], [fakeResult]]);
    try {
      const results = await searchMovieAgent({
        title: "The Matrix",
        imdbId: "tt0133093",
        year: 1999,
      });

      assert.deepEqual(results, [fakeResult]);
      assert.deepEqual(queries, [
        "{ImdbId:tt0133093}",
        "The Matrix {Year:1999}",
        "The Matrix",
      ]);
    } finally {
      restore();
    }
  });
});
