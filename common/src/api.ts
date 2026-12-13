import type { MovieQuery } from "./movie.ts";
import type { RpcRequest, RpcResponseSuccess } from "./rpc.ts";
import type { SubtitleQuery, SubtitleSearchResult } from "./subtitle.ts";
import type { TorrentProgress, TorrentSearchResult } from "./torrent.ts";

export type SubscriptionResult = {
  success: boolean;
  data: string;
};

export type ApiRoutes = {
  ping: {
    params: undefined;
    result: "pong";
  };
  "torrent.search": {
    params: MovieQuery;
    result: TorrentSearchResult;
  };
  "subtitle.search": {
    params: SubtitleQuery;
    result: SubtitleSearchResult;
  };
  "torrent.subscribe": {
    params: undefined;
    result: SubscriptionResult;
  };
  "torrent.unsubscribe": {
    params: undefined;
    result: SubscriptionResult;
  };
};

export type ApiNotifications = {
  "torrents.progress": {
    data: TorrentProgress[];
  };
};

export type ApiMethod = keyof ApiRoutes;
export type ApiNotificationMethod = keyof ApiNotifications;

export type ApiRequest<M extends ApiMethod = ApiMethod> = RpcRequest<
  M,
  ApiRoutes[M]["params"]
>;

export type ApiResponse<M extends ApiMethod = ApiMethod> = RpcResponseSuccess<
  ApiRoutes[M]["result"]
>;

export type ApiNotification<
  M extends ApiNotificationMethod = ApiNotificationMethod,
> = {
  jsonrpc: "2.0";
  method: M;
  params: ApiNotifications[M];
};
