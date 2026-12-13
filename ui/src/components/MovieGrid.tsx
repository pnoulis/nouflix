import { useState } from "react";
import type { CatalogueMovie } from "../tmdb.ts";

type MovieCardProps = {
  movie: CatalogueMovie;
  onSelect: (movie: CatalogueMovie) => void;
};

function MovieCard({ movie, onSelect }: MovieCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showPoster = Boolean(movie.posterUrl) && !imgFailed;

  return (
    <button
      type="button"
      className="movie-card"
      onClick={() => onSelect(movie)}
    >
      <div className="movie-poster">
        {showPoster ? (
          <img
            src={movie.posterUrl ?? undefined}
            alt={movie.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="poster-fallback">
            <span>{movie.title}</span>
            {movie.year && <small>{movie.year}</small>}
          </div>
        )}
        {movie.rating > 0 && (
          <span className="rating-badge">{movie.rating.toFixed(1)}</span>
        )}
      </div>
      <div className="movie-meta">
        <div className="movie-title" title={movie.title}>
          {movie.title}
        </div>
        <div className="movie-year">{movie.year ?? "—"}</div>
      </div>
    </button>
  );
}

type MovieGridProps = {
  movies: CatalogueMovie[];
  onSelect: (movie: CatalogueMovie) => void;
};

export function MovieGrid({ movies, onSelect }: MovieGridProps) {
  if (movies.length === 0) {
    return (
      <div className="empty-state">
        No movies matched your query. Try another title or genre.
      </div>
    );
  }

  return (
    <div className="movie-grid">
      {movies.map((movie) => (
        <MovieCard key={movie.id} movie={movie} onSelect={onSelect} />
      ))}
    </div>
  );
}
