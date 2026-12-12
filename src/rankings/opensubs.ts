import type { OpenSub, OpenSubAttrs } from "../subtitles/opensubs.types.ts";
import type { FieldRule, RankedItem } from "./rankings.types.ts";
import { rankItems, toNonNegativeNumber } from "./rankings.ts";

export interface OpenSubWeights {
  download_count: number;
  from_trusted: number;
  votes: number;
  ratings: number;
  points: number;
}

const DEFAULT_OPENSUB_WEIGHTS: OpenSubWeights = {
  download_count: 45,
  from_trusted: 25,
  ratings: 15,
  votes: 10,
  points: 5,
};

const RATING_PRIOR_VOTES = 5;

function dampedRating(attrs: OpenSubAttrs): number {
  const votes = toNonNegativeNumber(attrs.votes);
  const ratings = toNonNegativeNumber(attrs.ratings);
  if (votes === 0 || ratings === 0) return 0;
  return (votes * ratings) / (votes + RATING_PRIOR_VOTES);
}

export function rankOpenSubs<T extends OpenSub>(
  subtitles: readonly T[],
  weights: Partial<OpenSubWeights> = {},
): RankedItem<T>[] {
  const w: OpenSubWeights = { ...DEFAULT_OPENSUB_WEIGHTS, ...weights };

  const rules: FieldRule<T>[] = [
    {
      name: "download_count",
      getValue: (s) => s.attributes.download_count,
      weight: w.download_count,
      normalizer: "log-max",
    },
    {
      name: "from_trusted",
      getValue: (s) => s.attributes.from_trusted,
      weight: w.from_trusted,
      normalizer: "boolean",
    },
    {
      name: "ratings",
      getValue: (s) => dampedRating(s.attributes),
      weight: w.ratings,
      normalizer: "linear-max",
    },
    {
      name: "votes",
      getValue: (s) => s.attributes.votes,
      weight: w.votes,
      normalizer: "log-max",
    },
    {
      name: "points",
      getValue: (s) => s.attributes.points,
      weight: w.points,
      normalizer: "log-max",
    },
  ];

  return rankItems(subtitles, rules, {
    tieBreaker: (a, b) =>
      toNonNegativeNumber(b.attributes.download_count) -
      toNonNegativeNumber(a.attributes.download_count),
  });
}
