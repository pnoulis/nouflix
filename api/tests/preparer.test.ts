import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  MediaPreparer,
  buildConversionArgs,
  canDirectPlay,
  pickVideoFile,
  resolveDownloadPath,
} from "../src/media/preparer.ts";
import type { TransmissionTorrentFiles } from "../src/torrents/transmission.types.ts";

describe("media preparer helpers", () => {
  test("pickVideoFile selects largest video file and ignores non-videos", () => {
    const picked = pickVideoFile([
      { name: "Movie/cover.jpg", length: 500_000, bytes_completed: 500_000 },
      { name: "Movie/sample.mkv", length: 20_000_000, bytes_completed: 20_000_000 },
      { name: "Movie/feature.mkv", length: 2_000_000_000, bytes_completed: 2_000_000_000 },
      { name: "Movie/readme.nfo", length: 4_000, bytes_completed: 4_000 },
    ]);
    assert.equal(picked?.name, "Movie/feature.mkv");

    assert.equal(
      pickVideoFile([
        { name: "Album/01.mp3", length: 5_000_000, bytes_completed: 5_000_000 },
        { name: "Album/cover.jpg", length: 100_000, bytes_completed: 100_000 },
      ]),
      null,
    );
  });

  test("resolveDownloadPath maps Transmission dir and blocks path traversal", () => {
    const resolved = resolveDownloadPath(
      "/downloads/complete",
      "Movie/feature.mp4",
      "/srv/var/downloads",
    );
    assert.equal(resolved, "/srv/var/downloads/complete/Movie/feature.mp4");

    assert.throws(
      () =>
        resolveDownloadPath(
          "/downloads/complete",
          "../../../etc/passwd",
          "/srv/var/downloads",
        ),
      /escapes downloads directory/,
    );

    assert.throws(
      () =>
        resolveDownloadPath(
          "/other/dir",
          "Movie/feature.mp4",
          "/srv/var/downloads",
        ),
      /is outside/,
    );
  });

  test("canDirectPlay distinguishes browser-native MP4/WebM from MKV and unsupported codecs", () => {
    assert.equal(
      canDirectPlay("movie.mp4", { videoCodec: "h264", audioCodec: "aac" }),
      true,
    );
    assert.equal(
      canDirectPlay("movie.webm", { videoCodec: "vp9", audioCodec: "opus" }),
      true,
    );
    assert.equal(
      canDirectPlay("movie.mp4", { videoCodec: "h264", audioCodec: "ac3" }),
      false,
    );
    assert.equal(
      canDirectPlay("movie.mkv", { videoCodec: "h264", audioCodec: "aac" }),
      false,
    );
    assert.equal(
      canDirectPlay("movie.mp4", { videoCodec: "hevc", audioCodec: "aac" }),
      false,
    );
  });

  test("buildConversionArgs copies h264 video and transcodes incompatible audio to AAC with faststart", () => {
    const mkvH264Ac3 = buildConversionArgs("/in.mkv", "/tmp/out.mp4", {
      videoCodec: "h264",
      audioCodec: "ac3",
    });
    assert.ok(mkvH264Ac3.includes("-c:v"));
    assert.equal(mkvH264Ac3[mkvH264Ac3.indexOf("-c:v") + 1], "copy");
    assert.equal(mkvH264Ac3[mkvH264Ac3.indexOf("-c:a") + 1], "aac");
    assert.ok(mkvH264Ac3.includes("+faststart"));

    const mkvHevcDts = buildConversionArgs("/in.mkv", "/tmp/out.mp4", {
      videoCodec: "hevc",
      audioCodec: "dts",
    });
    assert.equal(mkvHevcDts[mkvHevcDts.indexOf("-c:v") + 1], "libx264");
    assert.equal(mkvHevcDts[mkvHevcDts.indexOf("-c:a") + 1], "aac");
  });
});

describe("MediaPreparer", () => {
  test("marks direct-play MP4 ready immediately, converts MKV via TMPDIR, and marks non-videos unavailable", async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "nouflix-prep-"));
    const completeDir = path.join(tmpRoot, "complete");
    await fs.mkdir(completeDir, { recursive: true });

    const mp4Path = path.join(completeDir, "ready.mp4");
    const mkvPath = path.join(completeDir, "movie.mkv");
    await fs.writeFile(mp4Path, "fake-mp4-data");
    await fs.writeFile(mkvPath, "fake-mkv-data");

    const torrents: TransmissionTorrentFiles[] = [
      {
        id: 1,
        name: "Ready Movie",
        hash_string: "hashmp4",
        download_dir: "/downloads/complete",
        percent_done: 1,
        files: [{ name: "ready.mp4", length: 1000, bytes_completed: 1000 }],
      },
      {
        id: 2,
        name: "MKV Movie",
        hash_string: "hashmkv",
        download_dir: "/downloads/complete",
        percent_done: 1,
        files: [{ name: "movie.mkv", length: 2000, bytes_completed: 2000 }],
      },
      {
        id: 3,
        name: "Music Album",
        hash_string: "hashmusic",
        download_dir: "/downloads/complete",
        percent_done: 1,
        files: [{ name: "track.mp3", length: 500, bytes_completed: 500 }],
      },
    ];

    let tmpOutputUsed = "";
    let resolveConvert!: () => void;
    const convertStarted = new Promise<void>((res) => {
      resolveConvert = res;
    });
    let releaseConvert!: () => void;
    const convertGate = new Promise<void>((res) => {
      releaseConvert = res;
    });

    const preparer = new MediaPreparer({
      downloadsDir: tmpRoot,
      fetchTorrents: async (ids) =>
        ids ? torrents.filter((t) => ids.includes(t.id)) : torrents,
      probe: async (filePath) =>
        filePath.endsWith(".mp4")
          ? { videoCodec: "h264", audioCodec: "aac" }
          : { videoCodec: "h264", audioCodec: "ac3" },
      convert: async (_inputPath, outputPath) => {
        tmpOutputUsed = outputPath;
        resolveConvert();
        await convertGate;
        await fs.writeFile(outputPath, "converted-mp4-bytes");
      },
    });

    try {
      await preparer.syncCompleted();
      await convertStarted;

      assert.equal(preparer.getStatus(1), "ready");
      assert.equal(preparer.getStatus(2), "preparing");
      assert.equal(preparer.getStatus(3), "unavailable");

      // Conversion output is staged inside os.tmpdir()
      assert.ok(tmpOutputUsed.startsWith(os.tmpdir()));

      const readyMedia = await preparer.getPlayableMedia(1);
      assert.deepEqual(readyMedia, {
        status: "ready",
        title: "Ready Movie",
        filePath: mp4Path,
        mimeType: "video/mp4",
        subtitleDirs: [],
      });

      releaseConvert();
      // Wait for queue to finish moving file
      for (let i = 0; i < 20 && preparer.getStatus(2) !== "ready"; i++) {
        await new Promise((r) => setTimeout(r, 10));
      }

      assert.equal(preparer.getStatus(2), "ready");
      const convertedMedia = await preparer.getPlayableMedia(2);
      assert.equal(convertedMedia.status, "ready");
      if (convertedMedia.status === "ready") {
        assert.equal(
          convertedMedia.filePath,
          path.join(tmpRoot, "stream", "hashmkv.mp4"),
        );
        assert.equal(
          await fs.readFile(convertedMedia.filePath, "utf8"),
          "converted-mp4-bytes",
        );
      }

      // Original MKV untouched
      assert.equal(await fs.readFile(mkvPath, "utf8"), "fake-mkv-data");
    } finally {
      preparer.stop();
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  test("listSubtitles discovers .srt files in the torrent's imdbId folder", async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "nouflix-subs-"));
    const movieDir = path.join(tmpRoot, "complete", "tt0099785");
    await fs.mkdir(movieDir, { recursive: true });

    const mp4Path = path.join(movieDir, "Home.Alone.mp4");
    await fs.writeFile(mp4Path, "mp4");
    await fs.writeFile(path.join(movieDir, "Home.Alone.en.srt"), "1\n00:00:01,000 --> 00:00:02,000\nHi\n");
    await fs.writeFile(path.join(movieDir, "Home.Alone.el.srt"), "1\n00:00:01,000 --> 00:00:02,000\nΓεια\n");

    const torrents: TransmissionTorrentFiles[] = [
      {
        id: 10,
        name: "Home Alone",
        hash_string: "hashhome",
        download_dir: "/downloads/complete/tt0099785",
        percent_done: 1,
        files: [{ name: "Home.Alone.mp4", length: 1000, bytes_completed: 1000 }],
      },
    ];

    const preparer = new MediaPreparer({
      downloadsDir: tmpRoot,
      fetchTorrents: async () => torrents,
      probe: async () => ({ videoCodec: "h264", audioCodec: "aac" }),
    });

    try {
      const tracks = await preparer.listSubtitles(10);
      assert.equal(tracks.length, 2);
      assert.deepEqual(
        tracks.map((t) => ({ fileName: t.fileName, lang: t.lang, label: t.label })),
        [
          { fileName: "Home.Alone.el.srt", lang: "el", label: "Greek" },
          { fileName: "Home.Alone.en.srt", lang: "en", label: "English" },
        ],
      );
    } finally {
      preparer.stop();
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  test("retries missing completed files through grace window and recovers when file appears", async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "nouflix-missing-"));
    const movieDir = path.join(tmpRoot, "complete", "tt1517451");
    await fs.mkdir(movieDir, { recursive: true });

    const mp4Path = path.join(movieDir, "movie.mp4");
    const torrents: TransmissionTorrentFiles[] = [
      {
        id: 7,
        name: "A Star Is Born",
        hash_string: "hashstar",
        download_dir: "/downloads/complete/tt1517451",
        percent_done: 1,
        files: [{ name: "movie.mp4", length: 1000, bytes_completed: 1000 }],
      },
    ];

    const preparer = new MediaPreparer({
      downloadsDir: tmpRoot,
      missingFileGraceMs: 25,
      fetchTorrents: async (ids) =>
        ids ? torrents.filter((t) => ids.includes(t.id)) : torrents,
      probe: async () => ({ videoCodec: "h264", audioCodec: "aac" }),
    });

    try {
      // Initially missing: stays "preparing" during the grace window
      await preparer.syncCompleted();
      assert.equal(preparer.getStatus(7), "preparing");

      // Still missing past grace window: settles to "unavailable"
      await new Promise((r) => setTimeout(r, 35));
      await preparer.syncCompleted();
      assert.equal(preparer.getStatus(7), "unavailable");

      // File lands on disk: getPlayableMedia and syncCompleted recover to "ready"
      await fs.writeFile(mp4Path, "fake-mp4-data");
      const media = await preparer.getPlayableMedia(7);
      assert.equal(media.status, "ready");
      assert.equal(preparer.getStatus(7), "ready");
    } finally {
      preparer.stop();
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
