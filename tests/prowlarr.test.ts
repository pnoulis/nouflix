import { test } from "node:test";
import assert from "node:assert/strict";
import { searchProwlarr } from "../src/indexers/prowlarr.ts";
import movies from "./data/movies.json" with { type: "json" };

test("searchProwlarr returns results for IMDb ID tt120737", async () => {
  const results = await searchProwlarr(movies[0]!.title);
  assert.ok(Array.isArray(results), "expected results to be an array");
  assert.ok(results.length > 0, "expected at least one search result");
});
