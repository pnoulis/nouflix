import assert from "node:assert/strict";
import { copyFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import * as esbuild from "esbuild";

const isServe = process.argv.includes("--serve");
const {
  MODE,
  NODE_ENV,
  ECMA_VERSION,
  SRCDIR_TOP,
  BUILDIR,
  NOUFLIX_API_WS_URI,
  SECRET_TMDB_API_KEY,
} = process.env;

assert(MODE, "Missing required environment variable MODE");
assert(NODE_ENV, "Missing required environment variable NODE_ENV");
assert(ECMA_VERSION, "Missing required environment variable ECMA_VERSION");
assert(SRCDIR_TOP, "Missing required environment variable SRCDIR_TOP");
assert(BUILDIR, "Missing required environment variable BUILDIR");
assert(
  NOUFLIX_API_WS_URI,
  "Missing required environment variable NOUFLIX_API_WS_URI",
);
assert(
  SECRET_TMDB_API_KEY,
  "Missing required environment variable SECRET_TMDB_API_KEY",
);

const isProd = MODE === "production";
const isProdBuild = isProd && !isServe;

/** @type {import("esbuild").Plugin} */
const copyHtmlPlugin = {
  name: "copy-html",
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length > 0) return;
      await mkdir(BUILDIR, { recursive: true });
      await copyFile(
        path.join(SRCDIR_TOP, "index.html"),
        path.join(BUILDIR, "index.html"),
      );
    });
  },
};

/** @type {import("esbuild").BuildOptions} */
const buildOptions = {
  entryPoints: [path.join(SRCDIR_TOP, "src/main.tsx")],
  outfile: path.join(BUILDIR, "app.js"),
  bundle: true,
  platform: "browser",
  format: "esm",
  target: ECMA_VERSION,
  jsx: "automatic",
  jsxDev: !isProdBuild,
  sourcemap: !isProdBuild,
  minify: isProdBuild,
  treeShaking: true,
  legalComments: isProdBuild ? "none" : "eof",
  drop: isProdBuild ? ["debugger"] : [],
  tsconfig: path.join(SRCDIR_TOP, "tsconfig.json"),
  logOverride: { "ignored-bare-import": "silent" },
  define: {
    "process.env.NODE_ENV": JSON.stringify(NODE_ENV),
    "process.env.MODE": JSON.stringify(MODE),
    __TMDB_API_KEY__: JSON.stringify(SECRET_TMDB_API_KEY),
    __NOUFLIX_WS_URL__: JSON.stringify(NOUFLIX_API_WS_URI),
  },
  plugins: [copyHtmlPlugin],
};

if (isServe) {
  const { VIDEOCLUB_HTTP_HOST, VIDEOCLUB_HTTP_PORT } = process.env;
  assert(
    VIDEOCLUB_HTTP_HOST,
    "Missing required environment variable VIDEOCLUB_HTTP_HOST",
  );
  const port = Number(VIDEOCLUB_HTTP_PORT);
  assert(port, "Missing required environment variable VIDEOCLUB_HTTP_PORT");

  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  const server = await ctx.serve({
    servedir: BUILDIR,
    host: VIDEOCLUB_HTTP_HOST,
    port,
  });
  console.log(
    `Nouflix videoclub dev server listening on http://${VIDEOCLUB_HTTP_HOST}:${server.port}`,
  );
} else {
  await rm(BUILDIR, { recursive: true, force: true });
  await esbuild.build(buildOptions);
}
