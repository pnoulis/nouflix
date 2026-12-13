import { useCallback, useEffect, useState } from "react";
import {
  TorrentStatus,
  formatSpeed,
  toPercent,
  type TorrentListResult,
  type TorrentProgress,
} from "nouflix-common";
import type { ConnectionStatus, NouflixRpcClient } from "../rpc.ts";

type DownloadsTabProps = {
  rpc: NouflixRpcClient;
  apiStatus: ConnectionStatus;
};

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const { speed, unit } = formatSpeed(bytes);
  return `${speed} ${unit}`;
}

function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function DownloadingTab({ rpc, apiStatus }: DownloadsTabProps) {
  const [torrents, setTorrents] = useState<TorrentProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const off = rpc.onNotification("torrents.progress", (params) => {
      if (Array.isArray(params?.data)) {
        setTorrents(params.data);
        setLoading(false);
        setError(null);
      }
    });

    return off;
  }, [rpc]);

  useEffect(() => {
    if (apiStatus !== "connected") return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      rpc.call<TorrentListResult>("torrent.list", { filter: "downloading" }),
      rpc.call("torrent.subscribe"),
    ])
      .then(([snapshot]) => {
        if (!cancelled) {
          setTorrents(Array.isArray(snapshot?.data) ? snapshot.data : []);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to subscribe to torrent progress",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (rpc.getStatus() === "connected") {
        rpc.call("torrent.unsubscribe").catch(() => {});
      }
    };
  }, [rpc, apiStatus]);

  return (
    <section className="downloads-panel" aria-label="Downloading torrents">
      <div className="downloads-header">
        <h2>Downloading ({torrents.length})</h2>
        <span className="downloads-subtitle">Live updates every 2s</span>
      </div>

      {apiStatus !== "connected" && (
        <div className="empty-state">
          Connect to the Nouflix API to view active downloads.
        </div>
      )}

      {apiStatus === "connected" && error && (
        <div className="alert-error">{error}</div>
      )}

      {apiStatus === "connected" && !error && loading && torrents.length === 0 ? (
        <div className="empty-state">Loading active downloads...</div>
      ) : apiStatus === "connected" && !error && torrents.length === 0 ? (
        <div className="empty-state">No active downloads.</div>
      ) : (
        apiStatus === "connected" && (
          <div className="downloads-list">
            {torrents.map((torrent) => {
              const pct = toPercent(torrent.percent_done);
              const { speed, unit } = formatSpeed(torrent.rate_download);
              return (
                <article key={torrent.id} className="download-card">
                  <div className="download-card-head">
                    <span className="download-title">
                      {torrent.name || `Torrent #${torrent.id}`}
                    </span>
                    <span className="download-percent">{pct}%</span>
                  </div>
                  <div
                    className="progress-track"
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="progress-fill"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="download-stats">
                    <span>
                      Speed: <strong>{speed} {unit}/s</strong>
                    </span>
                    <span>
                      ETA: <strong>{formatEta(torrent.eta)}</strong>
                    </span>
                    <span>
                      Size: <strong>{formatSize(torrent.total_size)}</strong>
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
    </section>
  );
}

export function CompletedTab({ rpc, apiStatus }: DownloadsTabProps) {
  const [torrents, setTorrents] = useState<TorrentProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCompleted = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await rpc.call<TorrentListResult>("torrent.list", {
          filter: "completed",
        });
        setTorrents(Array.isArray(res?.data) ? res.data : []);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load completed torrents",
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpc],
  );

  useEffect(() => {
    if (apiStatus !== "connected") return;
    void loadCompleted();
  }, [apiStatus, loadCompleted]);

  const hasPreparing = torrents.some(
    (t) => t.stream_status === "preparing" || t.stream_status === undefined,
  );

  useEffect(() => {
    if (apiStatus !== "connected" || !hasPreparing) return;
    const timer = setInterval(() => {
      void loadCompleted(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [apiStatus, hasPreparing, loadCompleted]);

  return (
    <section className="downloads-panel" aria-label="Completed torrents">
      <div className="downloads-header">
        <h2>Completed ({torrents.length})</h2>
        <button
          type="button"
          className="btn-secondary btn-sm"
          disabled={apiStatus !== "connected" || loading}
          onClick={() => void loadCompleted()}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {apiStatus !== "connected" && (
        <div className="empty-state">
          Connect to the Nouflix API to view completed downloads.
        </div>
      )}

      {apiStatus === "connected" && error && (
        <div className="alert-error">{error}</div>
      )}

      {apiStatus === "connected" && !error && loading && torrents.length === 0 ? (
        <div className="empty-state">Loading completed downloads...</div>
      ) : apiStatus === "connected" && !error && torrents.length === 0 ? (
        <div className="empty-state">No completed downloads yet.</div>
      ) : (
        apiStatus === "connected" && (
          <div className="downloads-list">
            {torrents.map((torrent) => {
              const pct = toPercent(torrent.percent_done, 0);
              const statusLabel =
                torrent.status === TorrentStatus.Seeding
                  ? "Seeding"
                  : "Completed";
              const streamStatus = torrent.stream_status ?? "preparing";
              return (
                <article key={torrent.id} className="download-card">
                  <div className="download-card-head">
                    <span className="download-title">
                      {torrent.name || `Torrent #${torrent.id}`}
                    </span>
                    <div className="download-card-actions">
                      <span className="tag-ok">{statusLabel}</span>
                      {streamStatus === "ready" && (
                        <a
                          href={rpc.getHttpUrl(`/stream/${torrent.id}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary btn-sm watch-link"
                        >
                          Watch
                        </a>
                      )}
                      {streamStatus === "preparing" && (
                        <span className="tag-preparing">Preparing...</span>
                      )}
                      {streamStatus === "failed" && (
                        <span className="tag-err">Conversion failed</span>
                      )}
                    </div>
                  </div>
                  <div className="download-stats">
                    <span>
                      Progress: <strong>{pct}%</strong>
                    </span>
                    <span>
                      Size: <strong>{formatSize(torrent.total_size)}</strong>
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
    </section>
  );
}
