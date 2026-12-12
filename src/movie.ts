import typia, { type IValidation } from "typia";

export type MovieQuery = {
  title: string;
  imdbid?: string;
  year?: number;
};

export const validateMovieQuery: (
  input: unknown,
) => typia.IValidation<MovieQuery> = typia.createValidate<MovieQuery>();
