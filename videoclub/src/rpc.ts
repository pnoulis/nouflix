import type {
  ApiNotificationMethod,
  ApiNotifications,
  RpcRequest,
  RpcResponse,
} from "nouflix-common";

export type ConnectionStatus = "connecting" | "connected" | "offline";

export type WebSocketLike = {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(
    type: "open" | "close" | "error",
    listener: () => void,
  ): void;
  addEventListener(
    type: "message",
    listener: (event: { data: unknown }) => void,
  ): void;
};

export type WebSocketFactory = (url: string) => WebSocketLike;

const WS_OPEN = 1;
const STORAGE_WS_KEY = "nouflix.wsUrl";

export class RpcError extends Error {
  readonly code: number | undefined;
  readonly data: unknown;

  constructor(message: string, code?: number, data?: unknown) {
    super(message);
    this.name = "RpcError";
    this.code = code;
    this.data = data;
  }
}

export function getDefaultWsUrl(): string {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_WS_KEY)?.trim();
    if (stored) return stored;
  } catch {
    // Ignore storage errors in non-browser environments
  }
  const builtIn =
    typeof __NOUFLIX_WS_URL__ !== "undefined" ? __NOUFLIX_WS_URL__.trim() : "";
  if (builtIn) return builtIn;
  throw new Error(
    "Missing required Nouflix API WebSocket URI (NOUFLIX_API_WS_URI)",
  );
}

export function saveWsUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) globalThis.localStorage?.setItem(STORAGE_WS_KEY, trimmed);
    else globalThis.localStorage?.removeItem(STORAGE_WS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getHttpBaseUrl(wsUrl: string): string {
  const parsed = new URL(wsUrl);
  if (parsed.protocol === "wss:") parsed.protocol = "https:";
  else if (parsed.protocol === "ws:") parsed.protocol = "http:";
  return parsed.toString().replace(/\/+$/, "");
}

type PendingCall = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

export type RpcClientOptions = {
  url?: string;
  createSocket?: WebSocketFactory;
  reconnectDelayMs?: number;
  defaultTimeoutMs?: number;
  autoConnect?: boolean;
};

export class NouflixRpcClient {
  private url: string;
  private readonly createSocket: WebSocketFactory;
  private readonly reconnectDelayMs: number;
  private readonly defaultTimeoutMs: number;
  private ws: WebSocketLike | null = null;
  private status: ConnectionStatus = "offline";
  private nextId = 1;
  private closed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pending = new Map<number, PendingCall>();
  private readonly listeners = new Set<(status: ConnectionStatus) => void>();
  private readonly notificationListeners = new Map<
    string,
    Set<(params: unknown) => void>
  >();
  private waiters: Array<{
    resolve: () => void;
    reject: (err: Error) => void;
  }> = [];

  constructor(options: RpcClientOptions = {}) {
    this.url = options.url ?? getDefaultWsUrl();
    this.createSocket =
      options.createSocket ??
      ((u) => new WebSocket(u) as unknown as WebSocketLike);
    this.reconnectDelayMs = options.reconnectDelayMs ?? 3000;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 15000;
    if (options.autoConnect !== false) this.connect();
  }

  getUrl(): string {
    return this.url;
  }

  getHttpUrl(pathname: string): string {
    const base = getHttpBaseUrl(this.url);
    const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
    return `${base}${normalizedPath}`;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  subscribe(listener: (status: ConnectionStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  onNotification<M extends ApiNotificationMethod>(
    method: M,
    listener: (params: ApiNotifications[M]) => void,
  ): () => void {
    let set = this.notificationListeners.get(method);
    if (!set) {
      set = new Set();
      this.notificationListeners.set(method, set);
    }
    const wrapped = listener as (params: unknown) => void;
    set.add(wrapped);
    return () => {
      set.delete(wrapped);
      if (set.size === 0) this.notificationListeners.delete(method);
    };
  }

  setUrl(nextUrl: string): void {
    const trimmed = nextUrl.trim();
    if (!trimmed || trimmed === this.url) return;
    this.url = trimmed;
    this.reconnect();
  }

  reconnect(): void {
    this.closed = false;
    this.resetSocket(new RpcError("WebSocket reconnecting"));
    this.connect();
  }

  close(): void {
    this.closed = true;
    this.resetSocket(new RpcError("WebSocket closed"));
    this.setStatus("offline");
  }

  async call<R = unknown, P = unknown>(
    method: string,
    params?: P,
    timeoutMs = this.defaultTimeoutMs,
  ): Promise<R> {
    await this.ensureConnected(timeoutMs);
    const socket = this.ws;
    if (!socket || socket.readyState !== WS_OPEN) {
      throw new RpcError(`Cannot reach Nouflix API at ${this.url}`);
    }
    const id = this.nextId++;
    const req: RpcRequest<string, P> =
      params !== undefined
        ? { jsonrpc: "2.0", id, method, params }
        : { jsonrpc: "2.0", id, method };

    return new Promise<R>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new RpcError(`Request "${method}" timed out`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => resolve(v as R),
        reject,
        timer,
      });
      try {
        socket.send(JSON.stringify(req));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new RpcError("Send failed"));
      }
    });
  }

  private setStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.listeners) listener(next);
  }

  private resetSocket(error: Error): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const prev = this.ws;
    this.ws = null;
    if (prev) prev.close();
    this.rejectPending(error);
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectDelayMs <= 0) return;
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelayMs);
  }

  private rejectPending(error: Error): void {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    this.pending.clear();
    const waiters = this.waiters;
    this.waiters = [];
    for (const w of waiters) w.reject(error);
  }

  private connect(): void {
    if (this.closed || (this.ws && this.ws.readyState === WS_OPEN)) return;
    this.setStatus("connecting");
    let socket: WebSocketLike;
    try {
      socket = this.createSocket(this.url);
    } catch {
      this.setStatus("offline");
      this.rejectPending(new RpcError(`Cannot connect to ${this.url}`));
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.addEventListener("open", () => {
      if (this.ws !== socket) return;
      this.setStatus("connected");
      const waiters = this.waiters;
      this.waiters = [];
      for (const w of waiters) w.resolve();
    });
    socket.addEventListener("message", (event) => {
      if (this.ws === socket) this.handleMessage(String(event.data));
    });
    socket.addEventListener("error", () => {
      if (this.ws !== socket) return;
      this.setStatus("offline");
      this.rejectPending(new RpcError(`WebSocket error (${this.url})`));
    });
    socket.addEventListener("close", () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.setStatus("offline");
      this.rejectPending(new RpcError("WebSocket connection closed"));
      this.scheduleReconnect();
    });
  }

  private ensureConnected(timeoutMs: number): Promise<void> {
    if (this.ws && this.ws.readyState === WS_OPEN) return Promise.resolve();
    if (!this.ws && !this.closed) this.connect();

    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== waiter);
        reject(new RpcError(`Timed out connecting to ${this.url}`));
      }, timeoutMs);
      const waiter = {
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (err: Error) => {
          clearTimeout(timer);
          reject(err);
        },
      };
      this.waiters.push(waiter);
    });
  }

  private handleMessage(raw: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;

    const msg = parsed as Partial<RpcResponse> & {
      method?: unknown;
      params?: unknown;
    };

    if (typeof msg.id !== "number") {
      if (typeof msg.method === "string") {
        const handlers = this.notificationListeners.get(msg.method);
        if (handlers) {
          for (const handler of handlers) handler(msg.params);
        }
      }
      return;
    }

    const entry = this.pending.get(msg.id);
    if (!entry) return;
    this.pending.delete(msg.id);
    clearTimeout(entry.timer);

    if ("error" in msg && msg.error && typeof msg.error === "object") {
      entry.reject(
        new RpcError(msg.error.message, msg.error.code, msg.error.data),
      );
    } else if ("result" in msg) {
      entry.resolve(msg.result);
    } else {
      entry.reject(new RpcError("Malformed RPC response"));
    }
  }
}
