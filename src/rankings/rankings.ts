import type { RankedItem, RankOptions, FieldRule } from "./rankings.types.ts";

export function toNonNegativeNumber(
  val: number | boolean | null | undefined,
): number {
  if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) {
    return 0;
  }
  return val;
}

/**
 * Ranks a list of items by reducing multiple heterogeneous fields into a single
 * 0–100 composite score using batch-relative, zero-anchored normalization.
 */
export function rankItems<T>(
  items: readonly T[],
  rules: readonly FieldRule<T>[],
  options: RankOptions<T> = {},
): RankedItem<T>[] {
  if (items.length === 0) return [];

  const activeRules = rules.filter((r) => r.weight > 0);
  const totalWeight = activeRules.reduce((sum, r) => sum + r.weight, 0);

  if (totalWeight === 0) {
    return items.map((item) => ({ item, score: 0, breakdown: {} }));
  }

  // Pass 1: Compute batch max per numeric rule for relative scaling
  const batchMax = new Map<string, number>();
  for (const rule of activeRules) {
    if (rule.normalizer === "boolean") continue;
    let max = 0;
    for (const item of items) {
      const num = toNonNegativeNumber(rule.getValue(item));
      if (num > max) max = num;
    }
    batchMax.set(rule.name, max);
  }

  // Pass 2: Normalize each field to [0, 1], apply weights, and sum
  const ranked: RankedItem<T>[] = items.map((item) => {
    let weightedSum = 0;
    const breakdown: Record<string, number> = {};

    for (const rule of activeRules) {
      const raw = rule.getValue(item);
      let normalized = 0;

      if (rule.normalizer === "boolean") {
        normalized = raw === true ? 1 : 0;
      } else {
        const num = toNonNegativeNumber(raw);
        const max = batchMax.get(rule.name) ?? 0;
        if (max > 0) {
          normalized =
            rule.normalizer === "log-max"
              ? Math.log1p(num) / Math.log1p(max)
              : num / max;
        }
      }

      if (rule.direction === "lower") {
        normalized = 1 - normalized;
      }

      const contribution = (normalized * rule.weight * 100) / totalWeight;
      weightedSum += contribution;
      breakdown[rule.name] = Number(contribution.toFixed(2));
    }

    return {
      item,
      score: Number(weightedSum.toFixed(2)),
      breakdown,
    };
  });

  // Pass 3: Sort descending by composite score with optional tie-breaker
  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return options.tieBreaker ? options.tieBreaker(a.item, b.item) : 0;
  });

  return ranked;
}
