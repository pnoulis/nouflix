import type { ProwlarrSearchResult } from "../indexers/prowlarr.types.ts";
import type { FieldRule, RankedItem } from "./rankings.types.ts";
import { rankItems, toNonNegativeNumber } from "./rankings.ts";

export interface ProwlarrWeights {
  seeders: number;
  grabs: number;
  seederRatio: number;
  age: number;
}

const DEFAULT_PROWLARR_WEIGHTS: ProwlarrWeights = {
  seeders: 50,
  grabs: 25,
  seederRatio: 15,
  age: 10,
};

function computeSeederRatio(torrent: ProwlarrSearchResult): number {
  const seeders = toNonNegativeNumber(torrent.seeders);
  if (seeders === 0) return 0;
  const leechers = toNonNegativeNumber(torrent.leechers);
  return seeders / (seeders + leechers);
}

export function rankProwlarr<T extends ProwlarrSearchResult>(
  torrents: readonly T[],
  weights: Partial<ProwlarrWeights> = {},
): RankedItem<T>[] {
  const w: ProwlarrWeights = {
    ...DEFAULT_PROWLARR_WEIGHTS,
    ...weights,
  };

  const rules: FieldRule<T>[] = [
    {
      name: "seeders",
      getValue: (t) => t.seeders,
      weight: w.seeders,
      normalizer: "log-max",
    },
    {
      name: "grabs",
      getValue: (t) => t.grabs,
      weight: w.grabs,
      normalizer: "log-max",
    },
    {
      name: "seederRatio",
      getValue: (t) => computeSeederRatio(t),
      weight: w.seederRatio,
      normalizer: "linear-max",
    },
    {
      name: "age",
      getValue: (t) => t.age,
      weight: w.age,
      normalizer: "log-max",
      direction: "lower",
    },
  ];

  return rankItems(torrents, rules, {
    tieBreaker: (a, b) =>
      toNonNegativeNumber(b.seeders) - toNonNegativeNumber(a.seeders),
  });
}
