import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  getCatalogueMovies,
  getMovieDetails,
  isFakeTmdbKey,
  searchMovies,
} from "../src/tmdb.ts";

describe("tmdb mock fallback", () => {
  test("detects fake API keys and returns mock catalogue", async () => {
    assert.equal(isFakeTmdbKey("FAKE_TMDB_API_KEY"), true);
    assert.equal(isFakeTmdbKey("real_v3_key_12345"), false);

    const page = await getCatalogueMovies("trending", 1, {
      apiKey: "FAKE_TMDB_API_KEY",
    });
    assert.equal(page.isMock, true);
    assert.ok(page.results.length >= 10);
    assert.equal(page.results[0]?.imdbId, "tt0120737");
  });

  test("filters mock movies by title, genre, or imdbId", async () => {
    const byTitle = await searchMovies("matrix", 1, {
      apiKey: "FAKE_TMDB_API_KEY",
    });
    assert.equal(byTitle.results.length, 1);
    assert.equal(byTitle.results[0]?.imdbId, "tt0133093");

    const byImdb = await searchMovies("tt0120737", 1, {
      apiKey: "FAKE_TMDB_API_KEY",
    });
    assert.equal(byImdb.results.length, 1);
    assert.equal(byImdb.results[0]?.id, 120);
  });

  test("returns mock movie details with genres and imdbId", async () => {
    const details = await getMovieDetails(120, {
      apiKey: "FAKE_TMDB_API_KEY",
    });
    assert.equal(details.imdbId, "tt0120737");
    assert.equal(details.year, 2001);
    assert.ok(details.genres.includes("Fantasy"));
  });
});

describe("tmdb live API client", () => {
  test("uses v3 api_key query param and maps movie list", async () => {
    let calledUrl = "";
    const fakeFetch = (async (input: string | URL | Request) => {
      calledUrl = String(input);
      return new Response(
        JSON.stringify({
          page: 2,
          total_pages: 5,
          results: [
            {
              id: 42,
              title: "Test Movie",
              release_date: "2025-06-01",
              vote_average: 7.86,
              overview: "Overview text",
              poster_path: "/poster.jpg",
              backdrop_path: "/back.jpg",
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const page = await getCatalogueMovies("popular", 2, {
      apiKey: "my_v3_key",
      fetchFn: fakeFetch,
    });

    assert.ok(calledUrl.includes("/3/movie/popular"));
    assert.ok(calledUrl.includes("api_key=my_v3_key"));
    assert.ok(calledUrl.includes("page=2"));
    assert.equal(page.isMock, false);
    assert.equal(page.totalPages, 5);
    assert.equal(page.results[0]?.year, 2025);
    assert.equal(page.results[0]?.rating, 7.9);
    assert.equal(
      page.results[0]?.posterUrl,
      "https://image.tmdb.org/t/p/w500/poster.jpg",
    );
  });

  test("uses v4 Bearer token header and resolves external_ids.imdb_id", async () => {
    let authHeader = "";
    let calledUrl = "";
    const fakeFetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      calledUrl = String(input);
      const headers = init?.headers as Record<string, string> | undefined;
      authHeader = headers?.authorization ?? "";
      return new Response(
        JSON.stringify({
          id: 99,
          title: "Live Film",
          release_date: "2024-03-15",
          vote_average: 8.1,
          overview: "Desc",
          runtime: 142,
          tagline: "Tag",
          genres: [{ id: 1, name: "Drama" }],
          external_ids: { imdb_id: "tt9999999" },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const details = await getMovieDetails(99, {
      apiKey: "eyJhbGciOiJIUzI1NiJ9.payload.signature",
      fetchFn: fakeFetch,
    });

    assert.ok(calledUrl.includes("append_to_response=external_ids"));
    assert.equal(authHeader, "Bearer eyJhbGciOiJIUzI1NiJ9.payload.signature");
    assert.equal(details.imdbId, "tt9999999");
    assert.deepEqual(details.genres, ["Drama"]);
    assert.equal(details.runtime, 142);
  });
});
