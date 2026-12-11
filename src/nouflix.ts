import { type IValidation } from "typia";
import {
  type ProwlarrSearchResult,
  MovieSearchParam,
  searchProwlarr,
} from "./prowlarr.ts";
import {
  searchOpenSubs,
  sortByThanks,
  sortByDownloadCount,
} from "./subtitles.ts";
import { writeFile } from "node:fs/promises";
import TEST_DATA_OPENSUBS from "../tests/test-data-opensubs.json" with { type: "json" };
import { validateOpenSub } from "./opensubs.ts";

const TEST_MOVIE_IMDBID = "120737";

if (!TEST_DATA_OPENSUBS.total_count) {
  throw new Error(`WARNING_NO_MATCHING_SUBS`);
}

for (const subtitle of TEST_DATA_OPENSUBS.data) {
  const result: IValidation = validateOpenSub(subtitle);
  if (!result.success) throw new Error(`WARNING_INVALID_DATA_OPENSUB`);
  console.log(result.success);
}
// for (let i = 0; i < TEST_DATA_OPENSUBS.data.length; i++) {

// }

// searchProwlarr(TEST_MOVIE_IMDBID, MovieSearchParam.imdbId).then(
//   (searchResults: ProwlarrSearchResult[]) => {},
// );

// searchOpenSubs(TEST_MOVIE_IMDBID, "2001").then((res) =>
//   writeFile('tests/test-data-opensubs.json', JSON.stringify(res, null, 2))
// );

// function filterOpenSubs(data: any[], language: string): any[] {
//   return data.filter((data) => data.attributes.language === language);
// }

// const sortedDownloadCount = sortByDownloadCount(TEST_DATA_OPENSUBS.data);
// const sortedThanks = sortByThanks(sortedDownloadCount);
// const greekSubs = filterOpenSubs(sortedDownloadCount, "el");
// console.dir(greekSubs.slice(0, 3), { depth: null });
