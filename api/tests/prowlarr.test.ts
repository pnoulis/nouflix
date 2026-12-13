import { describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSearchUrl,
  resolveTorrent,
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

describe("resolveTorrent", () => {
  test("downloads .torrent bytes and sends API key only to Prowlarr origin", async () => {
    const bytes = new Uint8Array([0x64, 0x38, 0x3a, 0x65]);
    let sentApiKey: string | null = null;

    const mocked = mock.method(
      globalThis,
      "fetch",
      async (_input: string | URL | Request, init?: RequestInit) => {
        sentApiKey = new Headers(init?.headers).get("x-api-key");
        return new Response(bytes, {
          status: 200,
          headers: { "content-type": "application/x-bittorrent" },
        });
      },
    );

    try {
      const result = await resolveTorrent({
        downloadUrl: "http://localhost:9696/1/download?id=42",
        magnetUrl: null,
      } as Torrent);

      assert.ok(result instanceof Uint8Array);
      assert.deepEqual(result, bytes);
      assert.ok(sentApiKey);
    } finally {
      mocked.mock.restore();
    }
  });

  test("follows HTTP redirect (stripping API key off-origin) and returns magnet URI", async () => {
    const magnet = "magnet:?xt=urn:btih:0123456789abcdef";
    const apiKeysSent: (string | null)[] = [];
    let call = 0;

    const mocked = mock.method(
      globalThis,
      "fetch",
      async (_input: string | URL | Request, init?: RequestInit) => {
        apiKeysSent.push(new Headers(init?.headers).get("x-api-key"));
        if (call++ === 0) {
          return new Response(null, {
            status: 302,
            headers: { location: "https://tracker.example/get/42" },
          });
        }
        return new Response(null, {
          status: 302,
          headers: { location: magnet },
        });
      },
    );

    try {
      const result = await resolveTorrent({
        downloadUrl: "http://localhost:9696/1/download?id=42",
        magnetUrl: null,
      } as Torrent);

      assert.equal(result, magnet);
      assert.ok(apiKeysSent[0]);
      assert.equal(apiKeysSent[1], null);
    } finally {
      mocked.mock.restore();
    }
  });

  test("falls back to magnetUrl when downloadUrl is absent", async () => {
    const magnet = "magnet:?xt=urn:btih:fedcba9876543210";
    const result = await resolveTorrent({
      downloadUrl: null,
      magnetUrl: magnet,
    } as Torrent);

    assert.equal(result, magnet);
  });

  test("resolves HTTP proxy URLs passed in magnetUrl via followTorrent", async () => {
    const magnet = "magnet:?xt=urn:btih:aaaaaaaaaaaaaaaa";
    const mocked = mock.method(
      globalThis,
      "fetch",
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: magnet },
        }),
    );

    try {
      const result = await resolveTorrent({
        downloadUrl: null,
        magnetUrl: "http://localhost:9696/1/download?link=abc",
      });
      assert.equal(result, magnet);
    } finally {
      mocked.mock.restore();
    }
  });

  test("throws on HTTP error or too many redirects", async () => {
    const mockedErr = mock.method(
      globalThis,
      "fetch",
      async () => new Response("Not Found", { status: 404 }),
    );
    try {
      await assert.rejects(
        () =>
          resolveTorrent({
            downloadUrl: "http://localhost:9696/1/download?id=99",
            magnetUrl: null,
          } as Torrent),
        /HTTP 404/,
      );
    } finally {
      mockedErr.mock.restore();
    }

    const mockedLoop = mock.method(
      globalThis,
      "fetch",
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://localhost:9696/loop" },
        }),
    );
    try {
      await assert.rejects(
        () =>
          resolveTorrent({
            downloadUrl: "http://localhost:9696/loop",
            magnetUrl: null,
          } as Torrent),
        /Too many redirects/,
      );
    } finally {
      mockedLoop.mock.restore();
    }
  });
});
