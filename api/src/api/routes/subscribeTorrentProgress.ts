import { type Context } from "../api.types.ts";
import { type WebSocket } from "ws";
import { TorrentStatus } from "../../torrents/transmission.types.ts";
import { getTorrentsState } from "../../torrents/transmission.ts";

const subscribers = new Set<WebSocket>();
let timer: NodeJS.Timeout | null = null;
const POLL_FREQUENCY = 2000; // 2s

export async function subscribeTorrentProgress(ctx: Context) {
  subscribe(ctx.ws);
  return { success: true, data: "subscribed to torrents.progress" };
}

export async function unsubscribeTorrentProgress(ctx: Context) {
  unsubscribe(ctx.ws);
  return { success: true, data: "unsubscribed from torrents.progress" };
}

function startPolling() {
  if (timer) return;
  timer = setInterval(async () => {
    try {
      const state = await getTorrentsState();

      // Filter downloading
      const downloading = state.torrents.filter(
        (torrent) => torrent.status === TorrentStatus.Downloading,
      );

      const response = JSON.stringify({
        jsonrpc: "2.0",
        method: "torrents.progress",
        params: {
          data: downloading,
        },
      });

      for (const ws of subscribers) {
        if (ws.readyState === ws.OPEN) ws.send(response);
        else subscribers.delete(ws);
      }

      if (subscribers.size === 0) stopPolling();
    } catch (err) {
      console.error("Failed to poll Transmission state:", err);
    }
  }, POLL_FREQUENCY);
}

function stopPolling() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}

function unsubscribe(ws: WebSocket) {
  subscribers.delete(ws);
  if (subscribers.size === 0) stopPolling();
}

function subscribe(ws: WebSocket) {
  if (subscribers.has(ws)) return;
  subscribers.add(ws);
  ws.once("close", () => unsubscribe(ws));
  startPolling();
}
