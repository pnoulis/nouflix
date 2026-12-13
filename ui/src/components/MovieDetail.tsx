import { useEffect, useMemo, useState } from "react";
import {
  ErrCode,
  Language,
  buildMovieQuery,
  buildSubtitleQuery,
  type DownloadSelectionParams,
  type Subtitle,
  type SubtitleSearchResult,
  type Torrent,
  type TorrentSearchResult,
} from "../api.types.ts";
import { RpcError, type NouflixRpcClient } from "../rpc.ts";
import {
  getMovieDetails,
  type CatalogueMovie,
  type CatalogueMovieDetail,
} from "../tmdb.ts";

type MovieDetailProps = {
  movie: CatalogueMovie;
  rpc: NouflixRpcClient;
  onClose: () => void;
};

type TorrentSort = "seeders" | "size";
type DownloadState =
  | { kind: "idle" | "submitting" }
  | { kind: "ok" | "unsupported" | "error"; message: string };

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const gb = bytes / 1024 ** 3;
  return gb >= 1
    ? `${gb.toFixed(2)} GB`
    : `${(bytes / 1024 ** 2).toFixed(0)} MB`;
}

const torrentKey = (t: Torrent, idx: number) =>
  t.guid ?? t.infoHash ?? `${t.id}-${idx}`;

export function MovieDetail({ movie, rpc, onClose }: MovieDetailProps) {
  const [details, setDetails] = useState<CatalogueMovieDetail | null>(null);
  const [torrents, setTorrents] = useState<Torrent[]>([]);
  const [torrentsLoading, setTorrentsLoading] = useState(true);
  const [torrentsError, setTorrentsError] = useState<string | null>(null);
  const [torrentSort, setTorrentSort] = useState<TorrentSort>("seeders");
  const [selectedTorrentId, setSelectedTorrentId] = useState<string | null>(
    null,
  );

  const [subLang, setSubLang] = useState<Language>(Language.en);
  const [subtitles, setSubtitles] = useState<Subtitle[]>([]);
  const [subsLoading, setSubsLoading] = useState(true);
  const [subsError, setSubsError] = useState<string | null>(null);
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [downloadState, setDownloadState] = useState<DownloadState>({
    kind: "idle",
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setDownloadState({ kind: "idle" });
    getMovieDetails(movie.id)
      .then((d) => !cancelled && setDetails(d))
      .catch(
        () =>
          !cancelled &&
          setDetails({ ...movie, runtime: null, genres: [], tagline: "" }),
      );
    return () => {
      cancelled = true;
    };
  }, [movie]);

  useEffect(() => {
    if (!details) return;
    let cancelled = false;
    setTorrentsLoading(true);
    setTorrentsError(null);
    setSelectedTorrentId(null);

    rpc
      .call<TorrentSearchResult>(
        "torrent.search",
        buildMovieQuery({
          title: details.title,
          imdbId: details.imdbId,
          year: details.year,
        }),
      )
      .then((res) => {
        if (!cancelled) setTorrents(Array.isArray(res?.data) ? res.data : []);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTorrents([]);
          setTorrentsError(
            err instanceof Error ? err.message : "Torrent search failed",
          );
        }
      })
      .finally(() => !cancelled && setTorrentsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [details, rpc]);

  useEffect(() => {
    if (!details) return;
    let cancelled = false;
    setSubsLoading(true);
    setSubsError(null);
    setSelectedSubId(null);

    rpc
      .call<SubtitleSearchResult>(
        "subtitle.search",
        buildSubtitleQuery({
          title: details.title,
          imdbId: details.imdbId,
          year: details.year,
          language: subLang,
        }),
      )
      .then((res) => {
        if (!cancelled) {
          setSubtitles(Array.isArray(res?.data?.data) ? res.data.data : []);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSubtitles([]);
          setSubsError(
            err instanceof Error ? err.message : "Subtitle search failed",
          );
        }
      })
      .finally(() => !cancelled && setSubsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [details, rpc, subLang]);

  const sortedTorrents = useMemo(
    () =>
      [...torrents].sort((a, b) =>
        torrentSort === "seeders"
          ? (b.seeders ?? -1) - (a.seeders ?? -1)
          : (b.size ?? 0) - (a.size ?? 0),
      ),
    [torrents, torrentSort],
  );

  const sortedSubtitles = useMemo(
    () =>
      [...subtitles].sort(
        (a, b) =>
          Number(b.attributes.from_trusted) -
            Number(a.attributes.from_trusted) ||
          b.attributes.download_count - a.attributes.download_count,
      ),
    [subtitles],
  );

  const selectedTorrent = useMemo(
    () =>
      sortedTorrents.find((t, i) => torrentKey(t, i) === selectedTorrentId) ??
      null,
    [sortedTorrents, selectedTorrentId],
  );

  const selectedSubtitle = useMemo(
    () => sortedSubtitles.find((s) => s.id === selectedSubId) ?? null,
    [sortedSubtitles, selectedSubId],
  );

  async function handleDownload() {
    if (!selectedTorrent || !details) return;
    setDownloadState({ kind: "submitting" });
    setCopied(false);

    const payload: DownloadSelectionParams = { title: details.title };
    if (details.imdbId) payload.imdbId = details.imdbId;
    if (selectedTorrent.magnetUrl)
      payload.magnetUrl = selectedTorrent.magnetUrl;
    if (selectedTorrent.downloadUrl) {
      payload.downloadUrl = selectedTorrent.downloadUrl;
    }
    if (selectedSubtitle) {
      payload.subtitleUrl = selectedSubtitle.attributes.url;
      payload.subtitleLanguage = subLang;
      const fileId = selectedSubtitle.attributes.files[0]?.file_id;
      if (fileId !== undefined) payload.subtitleFileId = fileId;
    }

    try {
      await rpc.call("torrent.download", payload);
      setDownloadState({
        kind: "ok",
        message: "Download sent to Nouflix API.",
      });
    } catch (err: unknown) {
      if (err instanceof RpcError && err.code === ErrCode.MethodNotFound) {
        setDownloadState({
          kind: "unsupported",
          message:
            "Backend method torrent.download is not implemented yet. Use the direct links below.",
        });
      } else {
        setDownloadState({
          kind: "error",
          message: err instanceof Error ? err.message : "Download failed",
        });
      }
    }
  }

  async function handleCopyMagnet() {
    const link = selectedTorrent?.magnetUrl ?? selectedTorrent?.downloadUrl;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const active = details ?? movie;
  const directLink = selectedTorrent?.magnetUrl ?? selectedTorrent?.downloadUrl;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={active.title}
      onClick={(ev) => ev.target === ev.currentTarget && onClose()}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2>{active.title}</h2>
            <div className="detail-meta">
              {active.year && <span>{active.year}</span>}
              {details?.runtime && <span>{details.runtime} min</span>}
              {active.rating > 0 && <span>★ {active.rating.toFixed(1)}</span>}
              {active.imdbId && <span className="tag">{active.imdbId}</span>}
              {details?.genres.map((g) => (
                <span key={g} className="tag">
                  {g}
                </span>
              ))}
            </div>
          </div>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        {active.overview && (
          <p className="detail-overview">{active.overview}</p>
        )}

        <div className="detail-sections">
          <section className="result-section">
            <div className="section-head">
              <h3>Torrents ({sortedTorrents.length})</h3>
              <select
                aria-label="Sort torrents"
                value={torrentSort}
                onChange={(ev) =>
                  setTorrentSort(ev.target.value as TorrentSort)
                }
              >
                <option value="seeders">Sort: Seeders</option>
                <option value="size">Sort: Size</option>
              </select>
            </div>
            {torrentsLoading ? (
              <div className="panel-msg">Searching torrents...</div>
            ) : torrentsError ? (
              <div className="panel-err">{torrentsError}</div>
            ) : sortedTorrents.length === 0 ? (
              <div className="panel-msg">No torrents found.</div>
            ) : (
              <div className="result-list">
                {sortedTorrents.slice(0, 30).map((t, idx) => {
                  const key = torrentKey(t, idx);
                  const selected = key === selectedTorrentId;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`result-row ${selected ? "selected" : ""}`}
                      onClick={() => {
                        setSelectedTorrentId(selected ? null : key);
                        setDownloadState({ kind: "idle" });
                      }}
                    >
                      <span className="row-title">
                        {t.title ?? t.fileName ?? "Unnamed torrent"}
                      </span>
                      <span className="row-meta">
                        <span>{formatBytes(t.size)}</span>
                        <span>S: {t.seeders ?? 0}</span>
                        <span>{t.indexer ?? "—"}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="result-section">
            <div className="section-head">
              <h3>Subtitles ({sortedSubtitles.length})</h3>
              <div className="lang-toggle">
                {([Language.en, Language.el] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    className={`btn-sm ${subLang === lang ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setSubLang(lang)}
                  >
                    {lang.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            {subsLoading ? (
              <div className="panel-msg">Searching subtitles...</div>
            ) : subsError ? (
              <div className="panel-err">{subsError}</div>
            ) : sortedSubtitles.length === 0 ? (
              <div className="panel-msg">
                No {subLang.toUpperCase()} subtitles found.
              </div>
            ) : (
              <div className="result-list">
                {sortedSubtitles.slice(0, 30).map((s) => {
                  const selected = s.id === selectedSubId;
                  const label =
                    s.attributes.release ||
                    s.attributes.files[0]?.file_name ||
                    s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`result-row ${selected ? "selected" : ""}`}
                      onClick={() => setSelectedSubId(selected ? null : s.id)}
                    >
                      <span className="row-title">{label}</span>
                      <span className="row-meta">
                        {s.attributes.from_trusted && (
                          <span className="tag-ok">Trusted</span>
                        )}
                        <span>↓ {s.attributes.download_count}</span>
                        <span>{s.attributes.language.toUpperCase()}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <footer className="modal-footer">
          <div className="selection-summary">
            {selectedTorrent ? (
              <>
                <strong>Torrent:</strong>{" "}
                {selectedTorrent.title ?? selectedTorrent.fileName}
                {selectedSubtitle && (
                  <>
                    {" · "}
                    <strong>Sub:</strong> {subLang.toUpperCase()}
                  </>
                )}
              </>
            ) : (
              <span>Select a torrent above to download.</span>
            )}
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={!selectedTorrent || downloadState.kind === "submitting"}
            onClick={handleDownload}
          >
            {downloadState.kind === "submitting"
              ? "Sending..."
              : "Download Selection"}
          </button>
        </footer>

        {"message" in downloadState && (
          <div className={`download-feedback feedback-${downloadState.kind}`}>
            <span>{downloadState.message}</span>
            {downloadState.kind === "unsupported" && (
              <div className="fallback-links">
                {directLink && (
                  <>
                    <a href={directLink} className="btn-secondary btn-sm">
                      Open Magnet / Link
                    </a>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={handleCopyMagnet}
                    >
                      {copied ? "Copied!" : "Copy Link"}
                    </button>
                  </>
                )}
                {selectedSubtitle?.attributes.url && (
                  <a
                    href={selectedSubtitle.attributes.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary btn-sm"
                  >
                    Open Subtitle
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
