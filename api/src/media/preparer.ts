import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { StreamStatus } from "nouflix-common";
import { getTorrentsWithFiles } from "../torrents/transmission.ts";
import type {
  TransmissionTorrentFile,
  TransmissionTorrentFiles,
} from "../torrents/transmission.types.ts";

const execFileAsync = promisify(execFile);

const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".mkv",
  ".webm",
  ".m4v",
  ".mov",
  ".avi",
  ".ogv",
]);

const MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
  ".ogv": "video/ogg",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".avi": "video/x-msvideo",
};

const MP4_AUDIO_CODECS = new Set(["aac", "mp3"]);
const WEBM_VIDEO_CODECS = new Set(["vp8", "vp9", "av1"]);
const WEBM_AUDIO_CODECS = new Set(["opus", "vorbis"]);

const POLL_INTERVAL_MS = 5000;
const MISSING_FILE_GRACE_MS = 30_000;

export type MediaProbe = {
  videoCodec: string | null;
  audioCodec: string | null;
};

export type SubtitleTrack = {
  fileName: string;
  filePath: string;
  lang: string;
  label: string;
};

export type PlayableMediaResult =
  | {
      status: "ready";
      title: string;
      filePath: string;
      mimeType: string;
      subtitleDirs: string[];
    }
  | { status: "preparing" | "failed" | "unavailable" | "not_found" };

type PreparedEntry =
  | {
      status: "ready";
      title: string;
      filePath: string;
      mimeType: string;
      subtitleDirs: string[];
    }
  | { status: "preparing" | "failed" | "unavailable" };

type ConversionJob = {
  hash: string;
  title: string;
  inputPath: string;
  outputPath: string;
  subtitleDirs: string[];
  probe: MediaProbe;
};

export type MediaPreparerOptions = {
  downloadsDir?: string;
  transmissionRoot?: string;
  pollIntervalMs?: number;
  missingFileGraceMs?: number;
  fetchTorrents?: (ids?: number[]) => Promise<TransmissionTorrentFiles[]>;
  probe?: (filePath: string) => Promise<MediaProbe>;
  convert?: (
    inputPath: string,
    outputPath: string,
    probe: MediaProbe,
  ) => Promise<void>;
};

export function pickVideoFile(
  files: TransmissionTorrentFile[],
): TransmissionTorrentFile | null {
  let best: TransmissionTorrentFile | null = null;
  for (const file of files) {
    const ext = path.extname(file.name).toLowerCase();
    if (!VIDEO_EXTENSIONS.has(ext)) continue;
    if (!best || file.length > best.length) {
      best = file;
    }
  }
  return best;
}

export function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

export function resolveDownloadPath(
  downloadDir: string,
  fileName: string,
  hostDownloadsDir: string,
  transmissionRoot = "/downloads",
): string {
  const rootAbs = path.resolve(hostDownloadsDir);
  const normalizedTxRoot = path.posix.normalize(transmissionRoot).replace(/\/+$/, "");
  const normalizedTxDir = path.posix.normalize(downloadDir).replace(/\/+$/, "");

  let relativeSubdir: string;
  if (normalizedTxDir === normalizedTxRoot) {
    relativeSubdir = "";
  } else if (normalizedTxDir.startsWith(`${normalizedTxRoot}/`)) {
    relativeSubdir = normalizedTxDir.slice(normalizedTxRoot.length + 1);
  } else {
    throw new Error(
      `Torrent download_dir "${downloadDir}" is outside "${transmissionRoot}"`,
    );
  }

  const candidate = path.resolve(rootAbs, relativeSubdir, fileName);
  if (candidate !== rootAbs && !candidate.startsWith(`${rootAbs}${path.sep}`)) {
    throw new Error(`Resolved path "${candidate}" escapes downloads directory`);
  }

  return candidate;
}

export async function probeMedia(filePath: string): Promise<MediaProbe> {
  const ffprobeBin = process.env.FFPROBE_BIN || "ffprobe";
  const { stdout } = await execFileAsync(ffprobeBin, [
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_streams",
    filePath,
  ]);

  const parsed = JSON.parse(stdout) as {
    streams?: Array<{ codec_type?: string; codec_name?: string }>;
  };
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];

  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");

  return {
    videoCodec: video?.codec_name?.toLowerCase() ?? null,
    audioCodec: audio?.codec_name?.toLowerCase() ?? null,
  };
}

export function canDirectPlay(filePath: string, probe: MediaProbe): boolean {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".mp4" || ext === ".m4v") {
    const videoOk = probe.videoCodec === "h264";
    const audioOk =
      probe.audioCodec === null || MP4_AUDIO_CODECS.has(probe.audioCodec);
    return videoOk && audioOk;
  }

  if (ext === ".webm") {
    const videoOk =
      probe.videoCodec !== null && WEBM_VIDEO_CODECS.has(probe.videoCodec);
    const audioOk =
      probe.audioCodec === null || WEBM_AUDIO_CODECS.has(probe.audioCodec);
    return videoOk && audioOk;
  }

  return false;
}

export function buildConversionArgs(
  inputPath: string,
  outputPath: string,
  probe: MediaProbe,
): string[] {
  const args: string[] = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    inputPath,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0?",
  ];

  if (probe.videoCodec === "h264") {
    args.push("-c:v", "copy");
  } else {
    args.push(
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
    );
  }

  if (probe.audioCodec !== null) {
    if (MP4_AUDIO_CODECS.has(probe.audioCodec)) {
      args.push("-c:a", "copy");
    } else {
      args.push("-c:a", "aac", "-ac", "2", "-b:a", "192k");
    }
  }

  args.push("-movflags", "+faststart", "-f", "mp4", outputPath);
  return args;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function moveFile(src: string, dest: string): Promise<void> {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  try {
    await fs.rename(src, dest);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code !== "EXDEV") {
      throw err;
    }
    const stagedDest = `${dest}.part`;
    try {
      await fs.copyFile(src, stagedDest);
      await fs.rename(stagedDest, dest);
    } catch (copyErr) {
      await fs.rm(stagedDest, { force: true }).catch(() => {});
      throw copyErr;
    } finally {
      await fs.rm(src, { force: true }).catch(() => {});
    }
  }
}

function sanitizeHash(hash: string): string {
  return hash.replace(/[^a-zA-Z0-9_-]/g, "");
}

const LANG_LABELS: Record<string, string> = {
  en: "English",
  el: "Greek",
};

export function inferSubtitleMeta(fileName: string): {
  lang: string;
  label: string;
} {
  const stem = fileName.replace(/\.(srt|vtt)$/i, "");
  const match = /\.([a-z]{2,3})$/i.exec(stem);
  const lang = match ? match[1]!.toLowerCase() : "und";
  const label = LANG_LABELS[lang] ?? (lang !== "und" ? lang.toUpperCase() : stem);
  return { lang, label };
}

export class MediaPreparer {
  private readonly downloadsDir: string;
  private readonly streamDir: string;
  private readonly transmissionRoot: string;
  private readonly pollIntervalMs: number;
  private readonly missingFileGraceMs: number;
  private readonly fetchTorrents: (
    ids?: number[],
  ) => Promise<TransmissionTorrentFiles[]>;
  private readonly probeFn: (filePath: string) => Promise<MediaProbe>;
  private readonly convertFn?: (
    inputPath: string,
    outputPath: string,
    probe: MediaProbe,
  ) => Promise<void>;

  private readonly entriesByHash = new Map<string, PreparedEntry>();
  private readonly hashByTorrentId = new Map<number, string>();
  private readonly missingSinceByHash = new Map<string, number>();
  private readonly queue: ConversionJob[] = [];
  private activeChild: ChildProcess | null = null;
  private activeTmpPath: string | null = null;
  private processingQueue = false;
  private syncing = false;
  private stopped = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(options: MediaPreparerOptions = {}) {
    this.downloadsDir = path.resolve(
      options.downloadsDir ??
        process.env.DOWNLOADS_DIR ??
        path.resolve(process.cwd(), "var/downloads"),
    );
    this.streamDir = path.join(this.downloadsDir, "stream");
    this.transmissionRoot =
      options.transmissionRoot ??
      process.env.TRANSMISSION_DOWNLOAD_DIR ??
      "/downloads";
    this.pollIntervalMs = options.pollIntervalMs ?? POLL_INTERVAL_MS;
    this.missingFileGraceMs =
      options.missingFileGraceMs ?? MISSING_FILE_GRACE_MS;
    this.fetchTorrents = options.fetchTorrents ?? getTorrentsWithFiles;
    this.probeFn = options.probe ?? probeMedia;
    if (options.convert) this.convertFn = options.convert;
  }

  start(): void {
    if (this.timer) return;
    this.stopped = false;
    void this.syncCompleted();
    this.timer = setInterval(() => {
      void this.syncCompleted();
    }, this.pollIntervalMs);
    this.timer.unref();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.queue.length = 0;
    if (this.activeChild) {
      this.activeChild.kill("SIGKILL");
      this.activeChild = null;
    }
    if (this.activeTmpPath) {
      const tmp = this.activeTmpPath;
      this.activeTmpPath = null;
      void fs.rm(tmp, { force: true }).catch(() => {});
    }
  }

  getStatus(torrentId: number): StreamStatus | undefined {
    const hash = this.hashByTorrentId.get(torrentId);
    if (!hash) return undefined;
    return this.entriesByHash.get(hash)?.status;
  }

  async syncCompleted(): Promise<void> {
    if (this.stopped || this.syncing) return;
    this.syncing = true;
    try {
      const torrents = await this.fetchTorrents();
      for (const torrent of torrents) {
        if (this.stopped) break;
        if (torrent.percent_done < 1) continue;
        await this.registerCompletedTorrent(torrent);
      }
    } catch (err) {
      console.error("Failed to sync completed torrents for streaming:", err);
    } finally {
      this.syncing = false;
    }
  }

  async getPlayableMedia(torrentId: number): Promise<PlayableMediaResult> {
    const existingHash = this.hashByTorrentId.get(torrentId);
    if (existingHash && !this.missingSinceByHash.has(existingHash)) {
      const entry = this.entriesByHash.get(existingHash);
      if (entry) {
        if (entry.status === "ready") {
          if (await fileExists(entry.filePath)) return entry;
          this.entriesByHash.delete(existingHash);
        } else {
          return entry;
        }
      }
    }

    const torrents = await this.fetchTorrents([torrentId]);
    const torrent = torrents[0];
    if (!torrent || torrent.percent_done < 1) {
      return { status: "not_found" };
    }

    await this.registerCompletedTorrent(torrent);
    const hash = sanitizeHash(torrent.hash_string) || String(torrent.id);
    return this.entriesByHash.get(hash) ?? { status: "not_found" };
  }

  async listSubtitles(torrentId: number): Promise<SubtitleTrack[]> {
    const media = await this.getPlayableMedia(torrentId);
    if (media.status !== "ready") return [];

    const tracks: SubtitleTrack[] = [];
    const seenNames = new Set<string>();

    for (const dir of media.subtitleDirs) {
      let entries: string[];
      try {
        entries = await fs.readdir(dir);
      } catch {
        continue;
      }

      for (const entry of entries.sort()) {
        if (!/\.(srt|vtt)$/i.test(entry)) continue;
        if (seenNames.has(entry)) continue;
        seenNames.add(entry);

        const { lang, label } = inferSubtitleMeta(entry);
        tracks.push({
          fileName: entry,
          filePath: path.join(dir, entry),
          lang,
          label,
        });
      }
    }

    // Disambiguate labels when multiple subtitle files share a language
    const labelCounts = new Map<string, number>();
    for (const t of tracks) {
      labelCounts.set(t.label, (labelCounts.get(t.label) ?? 0) + 1);
    }
    for (const t of tracks) {
      if ((labelCounts.get(t.label) ?? 0) > 1) {
        t.label = `${t.label} (${t.fileName})`;
      }
    }

    return tracks;
  }

  private collectSubtitleDirs(downloadDir: string, inputPath: string): string[] {
    const dirs: string[] = [];
    const completeRoot = path.join(this.downloadsDir, "complete");

    const addIfScoped = (dir: string) => {
      const resolved = path.resolve(dir);
      if (resolved === this.downloadsDir || resolved === completeRoot) return;
      if (!resolved.startsWith(`${this.downloadsDir}${path.sep}`)) return;
      if (!dirs.includes(resolved)) dirs.push(resolved);
    };

    try {
      const torrentDir = resolveDownloadPath(
        downloadDir,
        "",
        this.downloadsDir,
        this.transmissionRoot,
      );
      addIfScoped(torrentDir);
    } catch {
      // Ignore unresolvable torrentDir
    }
    addIfScoped(path.dirname(inputPath));
    return dirs;
  }

  private async registerCompletedTorrent(
    torrent: TransmissionTorrentFiles,
  ): Promise<void> {
    const hash = sanitizeHash(torrent.hash_string) || String(torrent.id);
    this.hashByTorrentId.set(torrent.id, hash);

    const existing = this.entriesByHash.get(hash);
    if (existing && !this.missingSinceByHash.has(hash)) {
      if (existing.status !== "ready" || (await fileExists(existing.filePath))) {
        return;
      }
      this.entriesByHash.delete(hash);
    }

    const videoFile = pickVideoFile(
      Array.isArray(torrent.files) ? torrent.files : [],
    );
    if (!videoFile) {
      this.missingSinceByHash.delete(hash);
      this.entriesByHash.set(hash, { status: "unavailable" });
      return;
    }

    let inputPath: string;
    try {
      inputPath = resolveDownloadPath(
        torrent.download_dir,
        videoFile.name,
        this.downloadsDir,
        this.transmissionRoot,
      );
    } catch (err) {
      console.error(`Invalid download path for torrent ${torrent.id}:`, err);
      this.missingSinceByHash.delete(hash);
      this.entriesByHash.set(hash, { status: "failed" });
      return;
    }

    const subtitleDirs = this.collectSubtitleDirs(
      torrent.download_dir,
      inputPath,
    );

    const cachedOutput = path.join(this.streamDir, `${hash}.mp4`);
    if (await fileExists(cachedOutput)) {
      this.missingSinceByHash.delete(hash);
      this.entriesByHash.set(hash, {
        status: "ready",
        title: torrent.name,
        filePath: cachedOutput,
        mimeType: "video/mp4",
        subtitleDirs,
      });
      return;
    }

    if (!(await fileExists(inputPath))) {
      // Transmission can report percent_done=1 before finishing its move from
      // incomplete-dir; keep retrying on subsequent syncs and hold "preparing"
      // during the grace window so the UI polls until the file lands.
      const now = Date.now();
      const missingSince = this.missingSinceByHash.get(hash) ?? now;
      this.missingSinceByHash.set(hash, missingSince);
      const status =
        now - missingSince < this.missingFileGraceMs
          ? "preparing"
          : "unavailable";
      this.entriesByHash.set(hash, { status });
      return;
    }

    this.missingSinceByHash.delete(hash);

    let probe: MediaProbe;
    try {
      probe = await this.probeFn(inputPath);
    } catch (err) {
      console.error(`Failed to probe media "${inputPath}":`, err);
      this.entriesByHash.set(hash, { status: "failed" });
      return;
    }

    if (!probe.videoCodec) {
      this.entriesByHash.set(hash, { status: "unavailable" });
      return;
    }

    if (canDirectPlay(inputPath, probe)) {
      this.entriesByHash.set(hash, {
        status: "ready",
        title: torrent.name,
        filePath: inputPath,
        mimeType: getMimeType(inputPath),
        subtitleDirs,
      });
      return;
    }

    this.entriesByHash.set(hash, { status: "preparing" });
    this.queue.push({
      hash,
      title: torrent.name,
      inputPath,
      outputPath: cachedOutput,
      subtitleDirs,
      probe,
    });
    void this.drainQueue();
  }

  private async drainQueue(): Promise<void> {
    if (this.processingQueue || this.stopped) return;
    this.processingQueue = true;

    try {
      while (this.queue.length > 0 && !this.stopped) {
        const job = this.queue.shift()!;
        const tmpPath = path.join(os.tmpdir(), `nouflix-${job.hash}.mp4`);
        this.activeTmpPath = tmpPath;

        try {
          if (this.convertFn) {
            await this.convertFn(job.inputPath, tmpPath, job.probe);
          } else {
            await this.runFfmpeg(job.inputPath, tmpPath, job.probe);
          }

          if (this.stopped) break;

          await moveFile(tmpPath, job.outputPath);
          this.entriesByHash.set(job.hash, {
            status: "ready",
            title: job.title,
            filePath: job.outputPath,
            mimeType: "video/mp4",
            subtitleDirs: job.subtitleDirs,
          });
        } catch (err) {
          await fs.rm(tmpPath, { force: true }).catch(() => {});
          if (!this.stopped) {
            console.error(`Failed to convert torrent ${job.hash}:`, err);
            this.entriesByHash.set(job.hash, { status: "failed" });
          }
        } finally {
          this.activeTmpPath = null;
        }
      }
    } finally {
      this.processingQueue = false;
    }
  }

  private runFfmpeg(
    inputPath: string,
    tmpOutputPath: string,
    probe: MediaProbe,
  ): Promise<void> {
    const ffmpegBin = process.env.FFMPEG_BIN || "ffmpeg";
    const args = buildConversionArgs(inputPath, tmpOutputPath, probe);

    return new Promise((resolve, reject) => {
      const child = spawn(ffmpegBin, args, {
        stdio: ["ignore", "ignore", "pipe"],
      });
      this.activeChild = child;

      let stderr = "";
      child.stderr.on("data", (chunk: Buffer) => {
        if (stderr.length < 4096) stderr += chunk.toString();
      });

      child.once("error", (err) => {
        if (this.activeChild === child) this.activeChild = null;
        reject(err);
      });

      child.once("close", (code) => {
        if (this.activeChild === child) this.activeChild = null;
        if (code === 0) {
          resolve();
        } else {
          reject(
            new Error(
              `ffmpeg exited with code ${code}${stderr ? `: ${stderr.trim()}` : ""}`,
            ),
          );
        }
      });
    });
  }
}

export const mediaPreparer = new MediaPreparer();
