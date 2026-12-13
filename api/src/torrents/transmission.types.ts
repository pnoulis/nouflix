import { TorrentStatus, type TorrentProgress } from "nouflix-common";

export { TorrentStatus };

export type AddTorrentRequest = {
  filename?: string; // filename or magnet link
  metainfo?: string; // base64-encoded .torrent file
  download_dir?: string; // path to download the torrent to
};

export type AddTorrentResponseSuccess = {
  torrent_added: {
    id: number;
    name: string;
    hash_string: string;
  };
};

export type AddTorrentResponseDuplicate = {
  torrent_duplicate: {
    id: number;
    name: string;
    hash_string: string;
  };
};

export type AddTorrentResponse =
  | AddTorrentResponseSuccess
  | AddTorrentResponseDuplicate;

export type TransmissionTorrent = TorrentProgress;

export type GetTorrentRequest = {
  ids?: string | number[];
  fields: string[];
};

export type GetTorrentResponseSuccess = {
  torrents: TransmissionTorrent[];
};

export type TransmissionTorrentFile = {
  name: string;
  length: number;
  bytes_completed: number;
};

export type TransmissionTorrentFiles = {
  id: number;
  name: string;
  hash_string: string;
  download_dir: string;
  percent_done: number;
  files: TransmissionTorrentFile[];
};

export type GetTorrentFilesResponseSuccess = {
  torrents: TransmissionTorrentFiles[];
};
