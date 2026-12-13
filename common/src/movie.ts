import typia from "typia";

export type MovieQuery = {
  title?: string;
  imdbId?: string;
  year?: number;
};

export const validateMovieQuery: (
  input: unknown,
) => typia.IValidation<MovieQuery> = typia.createValidate<MovieQuery>();

export function buildMovieQuery(input: {
  title?: string | null | undefined;
  imdbId?: string | null | undefined;
  year?: number | null | undefined;
}): MovieQuery {
  const query: MovieQuery = {};
  const title = input.title?.trim();
  const imdbId = input.imdbId?.trim();
  if (title) query.title = title;
  if (imdbId) query.imdbId = imdbId;
  if (typeof input.year === "number" && Number.isFinite(input.year)) {
    query.year = Math.trunc(input.year);
  }
  return query;
}
