export { Language } from "./language.ts";

export {
  ErrCode,
  ErrMsg,
  validateRpcRequest,
  validateRpcResponse,
  type MsgId,
  type RouteMethod,
  type RpcRequest,
  type RpcResponse,
  type RpcResponseSuccess,
  type RpcResponseError,
} from "./rpc.ts";

export {
  buildMovieQuery,
  validateMovieQuery,
  type MovieQuery,
} from "./movie.ts";

export {
  TorrentStatus,
  formatSpeed,
  toPercent,
  validateTorrentDownloadParams,
  validateTorrentListParams,
  type SpeedUnit,
  type FormattedSpeed,
  type StreamStatus,
  type TorrentProgress,
  type TorrentDownloadParams,
  type TorrentDownloadResult,
  type TorrentListFilter,
  type TorrentListParams,
  type TorrentListResult,
  type DownloadProtocol,
  type IndexerCategory,
  type Torrent,
  type TorrentSearchResponse,
  type TorrentSearchResult,
  type DownloadSelectionParams,
} from "./torrent.ts";

export type {
  SubscriptionResult,
  ApiRoutes,
  ApiNotifications,
  ApiMethod,
  ApiNotificationMethod,
  ApiRequest,
  ApiResponse,
  ApiNotification,
} from "./api.ts";

export {
  buildSubtitleQuery,
  validateSubtitleQuery,
  validateSubtitleDownloadParams,
  type SubtitleQuery,
  type SubtitleDownloadParams,
  type SubtitleDownloadResult,
  type Uploader,
  type SubtitleFile,
  type FeatureDetails,
  type SubtitleAttrs,
  type Subtitle,
  type SubtitleSearchResponse,
  type SubtitleSearchResult,
} from "./subtitle.ts";

export { capitalize } from "./misc.ts";

export {
  isRecord,
  isString,
  isNumber,
  isBoolean,
  isOptional,
} from "./validation.ts";

export {
  resolveResponseBody,
  REDIRECT_STATUS,
  isRedirectStatus,
} from "./http.ts";
