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
  AddTorrentResponseSuccess | AddTorrentResponseDuplicate;

export const TorrentStatus = {
  Stopped: 0,
  QueuedForVerification: 1,
  Verifying: 2,
  QueuedForDownload: 3,
  Downloading: 4,
  QueuedForSeeding: 5,
  Seeding: 6,
} as const;
export type TorrentStatus = (typeof TorrentStatus)[keyof typeof TorrentStatus];

export type TransmissionTorrent = {
  id: number;
  status: TorrentStatus;
  percent_done: number; /* 0.0 - 1 */
  rate_download: number; /* bytes/sec */
  eta: number; /* -1 = not available */
};

export type GetTorrentRequest = {
  ids: string | number[];
  fields: string[];
};

export type GetTorrentResponseSuccess = {
  torrents: TransmissionTorrent[];
};
