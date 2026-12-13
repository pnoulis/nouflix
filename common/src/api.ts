import type { MovieQuery } from "./movie.ts";
import type { RpcRequest, RpcResponseSuccess } from "./rpc.ts";
import type {
  SubtitleDownloadParams,
  SubtitleDownloadResult,
  SubtitleQuery,
  SubtitleSearchResult,
} from "./subtitle.ts";
import type {
  TorrentDownloadParams,
  TorrentDownloadResult,
  TorrentListParams,
  TorrentListResult,
  TorrentProgress,
  TorrentSearchResult,
} from "./torrent.ts";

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
  "torrent.download": {
    params: TorrentDownloadParams;
    result: TorrentDownloadResult;
  };
  "torrent.list": {
    params: TorrentListParams | undefined;
    result: TorrentListResult;
  };
  "subtitle.search": {
    params: SubtitleQuery;
    result: SubtitleSearchResult;
  };
  "subtitle.download": {
    params: SubtitleDownloadParams;
    result: SubtitleDownloadResult;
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
