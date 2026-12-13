import typia from "typia";

export type MovieQuery = {
  title?: string;
  imdbId?: string;
  year?: number;
};

export const validateMovieQuery: (
  input: unknown,
) => typia.IValidation<MovieQuery> = typia.createValidate<MovieQuery>();
