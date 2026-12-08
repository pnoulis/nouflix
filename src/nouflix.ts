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

const TEST_MOVIE_IMDBID = "tt0120737";

// searchProwlarr(TEST_MOVIE_IMDBID, MovieSearchParam.imdbId).then(
//   (searchResults: ProwlarrSearchResult[]) => {},
// );

// searchOpenSubs(TEST_MOVIE_IMDBID).then((res) =>
//   writeFile('tests/test-data-opensubs.json', JSON.stringify(res, null, 2))
// );

function filterOpenSubs(data: any[], language: string): any[] {
  return data.filter((data) => data.attributes.language === language);
}

const sortedDownloadCount = sortByDownloadCount(TEST_DATA_OPENSUBS.data);
const sortedThanks = sortByThanks(sortedDownloadCount);
const greekSubs = filterOpenSubs(sortedDownloadCount, "el");
console.dir(greekSubs.slice(0, 3), { depth: null });
