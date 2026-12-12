import { type IValidation } from "typia";
import {
  type ProwlarrSearchResult,
  MovieSearchParam,
  searchProwlarr,
} from "./prowlarr.ts";
import { writeFile } from "node:fs/promises";
import TEST_DATA_OPENSUBS from "../tests/test-data-opensubs.json" with { type: "json" };
import TEST_DATA_OPENSUBS_ENGLISH from "../tests/test-data-opensubs.en.json" with { type: "json" };
import TEST_DATA_OPENSUBS_GREEK from "../tests/test-data-opensubs.el.json" with { type: "json" };
import { validateOpenSub } from "./opensubs.ts";
import { rankOpenSubs } from "./rankings/opensubs.ts";
import { searchOpenSubs, processOpenSubSearchResponse } from "./opensubs.ts";
import { ELanguage } from "./constants.ts";

const TEST_MOVIE_IMDBID = "120737";
const TEST_MOVIE_YEAR = 2001;

let result;
const englishSubs = TEST_DATA_OPENSUBS_ENGLISH;
result = processOpenSubSearchResponse(englishSubs);
const rankedEnglishSubs = rankOpenSubs(result.data).slice(0, 5);
if (result.errors.length) throw new Error("INVALID DATA");
const greekSubs = TEST_DATA_OPENSUBS_GREEK;
result = processOpenSubSearchResponse(greekSubs);
const rankedGreekSubs = rankOpenSubs(result.data).slice(0, 5);
if (result.errors.length) throw new Error("INVALID DATA");
console.log(rankedEnglishSubs);
console.log(rankedGreekSubs);

