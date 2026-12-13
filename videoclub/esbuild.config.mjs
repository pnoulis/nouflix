import * as esbuild from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const isServe = process.argv.includes("--serve");
const mode = process.env.MODE || "development";
const nodeEnv = process.env.NODE_ENV || mode;
const isProd = mode === "production";
const srcDirTop = process.env.SRCDIR_TOP || ".";
const outDir = process.env.BUILDIR || "build";

const nouflixApiWsUri = process.env.NOUFLIX_API_WS_URI;
if (!nouflixApiWsUri) {
  throw new Error("Missing required environment variable NOUFLIX_API_WS_URI");
}
const secretTmdbApiKey = process.env.SECRET_TMDB_API_KEY;
if (!secretTmdbApiKey) {
  throw new Error("Missing required environment variable SECRET_TMDB_API_KEY");
}

/** @type {import("esbuild").Plugin} */
const copyHtmlPlugin = {
  name: "copy-html",
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length > 0) return;
      await mkdir(outDir, { recursive: true });
      await copyFile(
        path.join(srcDirTop, "index.html"),
        path.join(outDir, "index.html"),
      );
    });
  },
};

/** @type {import("esbuild").BuildOptions} */
const buildOptions = {
  entryPoints: [path.join(srcDirTop, "src/main.tsx")],
  outfile: path.join(outDir, "app.js"),
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "esnext",
  jsx: "automatic",
  sourcemap: !isProd || isServe,
  minify: isProd && !isServe,
  tsconfig: path.join(srcDirTop, "tsconfig.json"),
  logOverride: { "ignored-bare-import": "silent" },
  define: {
    "process.env.NODE_ENV": JSON.stringify(nodeEnv),
    __TMDB_API_KEY__: JSON.stringify(secretTmdbApiKey),
    __NOUFLIX_WS_URL__: JSON.stringify(nouflixApiWsUri),
  },
  plugins: [copyHtmlPlugin],
};

if (isServe) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  const host = process.env.VIDEOCLUB_HTTP_HOST;
  if (!host) {
    throw new Error(
      "Missing required environment variable VIDEOCLUB_HTTP_HOST",
    );
  }
  const port = Number(process.env.VIDEOCLUB_HTTP_PORT);
  if (!port) {
    throw new Error(
      "Missing required environment variable VIDEOCLUB_HTTP_PORT",
    );
  }
  const server = await ctx.serve({ servedir: outDir, host, port });
  console.log(
    `Nouflix videoclub dev server listening on http://${host}:${server.port}`,
  );
} else {
  await esbuild.build(buildOptions);
}
