// https://github.com/transmission/transmission/blob/main/docs/rpc-spec.md
import { URL } from "node:url";
import assert from "node:assert/strict";
import {
  validateRpcResponse,
  resolveResponseBody,
  isString,
  type RpcResponseSuccess,
  type RouteMethod,
} from "nouflix-common";

import type {
  AddTorrentRequest,
  AddTorrentResponse,
  GetTorrentFilesResponseSuccess,
  GetTorrentRequest,
  GetTorrentResponseSuccess,
  TransmissionTorrentFiles,
} from "./transmission.types.ts";

assert(
  process.env.TRANSMISSION_HTTP_URI,
  "Missing required environment variable TRANSMISSION_HTTP_URI",
);
const TRANSMISSION_HTTP_URI: string = process.env.TRANSMISSION_HTTP_URI;

let TRANSMISSION_SESSION_ID = "";
let rpcId = 0;

export async function sendRequest(
  method: RouteMethod,
  payload: Record<string, unknown>,
  tries = 2,
): Promise<RpcResponseSuccess> {
  if (tries <= 0) {
    throw new Error("Too many recursive transmission requests");
  }

  const url = new URL(TRANSMISSION_HTTP_URI);

  const request = {
    jsonrpc: "2.0",
    id: ++rpcId,
    method,
    params: payload,
  };

  const res = await fetch(url, {
    method: "POST",
    body: JSON.stringify(request),
    headers: {
      "content-type": "application/json",
      "x-transmission-session-id": TRANSMISSION_SESSION_ID,
    },
  });

  if (res.status === 409) {
    await res.body?.cancel();
    TRANSMISSION_SESSION_ID =
      res.headers.get("x-transmission-session-id") || "";
    if (!TRANSMISSION_SESSION_ID) {
      throw new Error("409 response missing x-transmission-session-id header");
    }
    return sendRequest(method, payload, tries - 1);
  }

  const body = await resolveResponseBody(res);

  if (!res.ok) throw new Error(`HTTP ${res.status}`, { cause: body });

  const result = validateRpcResponse(body);

  if (!result.success) {
    throw new Error("Invalid Transmission response", { cause: result.data });
  }

  if ("error" in result.data) {
    throw new Error("Transmission API error", { cause: result.data.error });
  }

  return result.data;
}

export async function addTorrent(
  torrent: string | Uint8Array,
  downloadDir?: string,
): Promise<AddTorrentResponse> {
  const payload: AddTorrentRequest = {};

  if (torrent instanceof Uint8Array) {
    payload.metainfo = torrent.toBase64();
  } else if (isString(torrent)) {
    payload.filename = torrent;
  } else {
    throw new Error("Torrent must be either a magnet link or a torrent file");
  }

  if (downloadDir) {
    payload.download_dir = downloadDir;
  }

  const res = await sendRequest("torrent_add", payload);

  return res.result as AddTorrentResponse;
}

export async function getTorrentsState(
  ids?: string | number[],
): Promise<GetTorrentResponseSuccess> {
  const payload: GetTorrentRequest = {
    fields: [
      "id",
      "name",
      "status",
      "percent_done",
      "rate_download",
      "eta",
      "total_size",
    ],
  };
  if (ids !== undefined) {
    payload.ids = ids;
  }

  const res = await sendRequest("torrent_get", payload);

  return res.result as GetTorrentResponseSuccess;
}

export async function getTorrentsWithFiles(
  ids?: number[],
): Promise<TransmissionTorrentFiles[]> {
  const payload: GetTorrentRequest = {
    fields: ["id", "name", "hash_string", "download_dir", "percent_done", "files"],
  };
  if (ids !== undefined) {
    payload.ids = ids;
  }

  const res = await sendRequest("torrent_get", payload);
  const result = res.result as GetTorrentFilesResponseSuccess;
  return Array.isArray(result?.torrents) ? result.torrents : [];
}
