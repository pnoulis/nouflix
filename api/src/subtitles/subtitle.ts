import typia from "typia";
import type { Language } from "../misc.types.ts";

export type SubtitleQuery = {
  title?: string;
  language: Language;
  imdbId?: string;
  year?: number;
};

export const validateSubtitleQuery: (
  input: unknown,
) => typia.IValidation<SubtitleQuery> = typia.createValidate<SubtitleQuery>();
