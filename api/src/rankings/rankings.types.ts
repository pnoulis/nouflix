export type NormalizerType = "log-max" | "linear-max" | "boolean";

export interface FieldRule<T> {
  /** Unique label for debugging/breakdown output */
  name: string;
  /** Extracts the raw field value from an item */
  getValue: (item: T) => number | boolean | null | undefined;
  /** Importance weight on a 0–100 scale */
  weight: number;
  /** How to normalize this field to [0, 1] relative to the batch */
  normalizer: NormalizerType;
  /** Set to "lower" for fields where smaller values are better (e.g., age) */
  direction?: "higher" | "lower";
}

export interface RankedItem<T> {
  item: T;
  /** Final composite score on a 0–100 scale */
  score: number;
  /** Per-field weighted contribution (useful for tuning and debugging) */
  breakdown: Record<string, number>;
}

export interface RankOptions<T> {
  /** Optional tie-breaker when two items have equal composite scores */
  tieBreaker?: (a: T, b: T) => number;
}
