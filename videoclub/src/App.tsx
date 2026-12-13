import { useEffect, useMemo, useState, type FormEvent } from "react";
import { MovieGrid } from "./components/MovieGrid.tsx";
import { MovieDetail } from "./components/MovieDetail.tsx";
import {
  NouflixRpcClient,
  getDefaultWsUrl,
  saveWsUrl,
  type ConnectionStatus,
} from "./rpc.ts";
import {
  getCatalogueMovies,
  getTmdbApiKey,
  isFakeTmdbKey,
  saveTmdbApiKey,
  searchMovies,
  type CatalogueCategory,
  type CatalogueMovie,
} from "./tmdb.ts";

const CATEGORIES: Array<{ id: CatalogueCategory; label: string }> = [
  { id: "trending", label: "Trending" },
  { id: "popular", label: "Popular" },
  { id: "top_rated", label: "Top Rated" },
];

export function App() {
  const rpc = useMemo(() => new NouflixRpcClient({ autoConnect: false }), []);
  const [apiStatus, setApiStatus] = useState<ConnectionStatus>(() =>
    rpc.getStatus(),
  );
  const [category, setCategory] = useState<CatalogueCategory>("trending");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [movies, setMovies] = useState<CatalogueMovie[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isMock, setIsMock] = useState(isFakeTmdbKey());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedMovie, setSelectedMovie] = useState<CatalogueMovie | null>(
    null,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tmdbKeyInput, setTmdbKeyInput] = useState(() => getTmdbApiKey());
  const [wsUrlInput, setWsUrlInput] = useState(() => getDefaultWsUrl());
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const unsubscribe = rpc.subscribe(setApiStatus);
    rpc.reconnect();
    return () => {
      unsubscribe();
      rpc.close();
    };
  }, [rpc]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const req = debouncedQuery
      ? searchMovies(debouncedQuery, 1)
      : getCatalogueMovies(category, 1);

    req
      .then((res) => {
        if (cancelled) return;
        setMovies(res.results);
        setPage(res.page);
        setTotalPages(res.totalPages);
        setIsMock(res.isMock);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load movies",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [category, debouncedQuery, reloadTick]);

  async function handleLoadMore() {
    if (loading || page >= totalPages) return;
    setLoading(true);
    try {
      const next = page + 1;
      const res = debouncedQuery
        ? await searchMovies(debouncedQuery, next)
        : await getCatalogueMovies(category, next);
      setMovies((prev) => [...prev, ...res.results]);
      setPage(res.page);
      setTotalPages(res.totalPages);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load more");
    } finally {
      setLoading(false);
    }
  }

  function handleSaveSettings(ev: FormEvent) {
    ev.preventDefault();
    saveTmdbApiKey(tmdbKeyInput);
    saveWsUrl(wsUrlInput);
    rpc.setUrl(wsUrlInput || getDefaultWsUrl());
    setSettingsOpen(false);
    setReloadTick((n) => n + 1);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">N</span>
          <h1>Nouflix</h1>
        </div>
        <div className="search-box">
          <input
            type="search"
            placeholder="Search movies by title, genre, or IMDb ID..."
            value={searchInput}
            onChange={(ev) => setSearchInput(ev.target.value)}
            aria-label="Search movies"
          />
          {searchInput && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setSearchInput("")}
            >
              Clear
            </button>
          )}
        </div>
        <div className="topbar-actions">
          <span className={`status-pill status-${apiStatus}`}>
            <span className="status-dot" />
            API: {apiStatus}
          </span>
          {apiStatus === "offline" && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => rpc.reconnect()}
            >
              Retry
            </button>
          )}
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setSettingsOpen((open) => !open)}
          >
            Settings
          </button>
        </div>
      </header>

      {settingsOpen && (
        <form className="settings-panel" onSubmit={handleSaveSettings}>
          <div className="settings-field">
            <label htmlFor="tmdb-key">TMDB API Key / Bearer Token</label>
            <input
              id="tmdb-key"
              value={tmdbKeyInput}
              onChange={(ev) => setTmdbKeyInput(ev.target.value)}
              placeholder="FAKE_TMDB_API_KEY"
            />
          </div>
          <div className="settings-field">
            <label htmlFor="ws-url">Nouflix WebSocket URL</label>
            <input
              id="ws-url"
              value={wsUrlInput}
              onChange={(ev) => setWsUrlInput(ev.target.value)}
              placeholder="ws://localhost:8080"
            />
          </div>
          <div className="settings-actions">
            <button type="submit" className="btn-primary btn-sm">
              Save
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setSettingsOpen(false)}
            >
              Close
            </button>
          </div>
        </form>
      )}

      <nav className="category-bar" aria-label="Catalogue categories">
        <div className="tabs">
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`tab ${!debouncedQuery && category === item.id ? "active" : ""}`}
              onClick={() => {
                setSearchInput("");
                setCategory(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        {isMock && (
          <span className="mock-badge">
            Mock catalogue active — set a TMDB key in Settings for live listings
          </span>
        )}
      </nav>

      {error && <div className="alert-error">{error}</div>}

      <main>
        {loading && movies.length === 0 ? (
          <div className="empty-state">Loading catalogue...</div>
        ) : (
          <MovieGrid movies={movies} onSelect={setSelectedMovie} />
        )}
        {page < totalPages && (
          <div className="load-more-row">
            <button
              type="button"
              className="btn-secondary"
              disabled={loading}
              onClick={handleLoadMore}
            >
              {loading ? "Loading..." : "Load More"}
            </button>
          </div>
        )}
      </main>

      {selectedMovie && (
        <MovieDetail
          movie={selectedMovie}
          rpc={rpc}
          onClose={() => setSelectedMovie(null)}
        />
      )}
    </div>
  );
}
