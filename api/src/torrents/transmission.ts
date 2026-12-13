// https://github.com/transmission/transmission/blob/main/docs/rpc-spec.md
import { URL } from "node:url";
import assert from "node:assert/strict";
import {
  validateRpcResponse,
  resolveResponseBody,
  type RpcRequest,
  type RpcResponseSuccess,
} from "nouflix-common";

assert(
  process.env.TRANSMISSION_HTTP_URI,
  "Missing required environment variable TRANSMISSION_HTTP_URI",
);
const TRANSMISSION_HTTP_URI: string = process.env.TRANSMISSION_HTTP_URI;

let TRANSMISSION_SESSION_ID = "";

export async function sendRequest(
  payload: RpcRequest,
  tries = 2,
): Promise<RpcResponseSuccess> {
  if (tries <= 0) {
    throw new Error("Too many recursive transmission requests");
  }

  const url = new URL(TRANSMISSION_HTTP_URI);

  const res = await fetch(url, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: {
      "content-type": "application/json",
      "x-transmission-session-id": TRANSMISSION_SESSION_ID,
    },
  });

  if (res.status === 409) {
    await res.body?.cancel();
    TRANSMISSION_SESSION_ID = res.headers.get("x-transmission-session-id")!;
    if (!TRANSMISSION_SESSION_ID) {
      throw new Error("409 response missing x-transmission-session-id header");
    }
    return sendRequest(payload, tries - 1);
  }

  const body = await resolveResponseBody(res);

  if (!res.ok) throw new Error(`HTTP ${res.status}`, { cause: body });

  const result = validateRpcResponse(body);

  if (!result.success) {
    throw new Error("Invalid Transmission response", { cause: result.data });
  }

  if ("error" in result.data) {
    throw new Error("Transmission API error", { cause: result.data });
  }

  return result.data;
}
