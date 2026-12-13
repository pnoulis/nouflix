import * as esbuild from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const isServe = process.argv.includes("--serve");
const outDir = "build";

/** @type {import("esbuild").Plugin} */
const copyHtmlPlugin = {
  name: "copy-html",
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length > 0) return;
      await mkdir(outDir, { recursive: true });
      await copyFile("index.html", path.join(outDir, "index.html"));
    });
  },
};

/** @type {import("esbuild").BuildOptions} */
const buildOptions = {
  entryPoints: ["src/main.tsx"],
  outfile: path.join(outDir, "app.js"),
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "esnext",
  jsx: "automatic",
  sourcemap: isServe,
  minify: !isServe,
  tsconfig: "tsconfig.json",
  logOverride: { "ignored-bare-import": "silent" },
  define: {
    __TMDB_API_KEY__: JSON.stringify(
      process.env.TMDB_API_KEY || "FAKE_TMDB_API_KEY",
    ),
    __NOUFLIX_WS_URL__: JSON.stringify(process.env.NOUFLIX_WS_URL || ""),
  },
  plugins: [copyHtmlPlugin],
};

if (isServe) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  const host = process.env.VIDEOCLUB_HOST || "0.0.0.0";
  const port = Number(process.env.VIDEOCLUB_PORT) || 3000;
  const server = await ctx.serve({ servedir: outDir, host, port });
  console.log(
    `Nouflix videoclub dev server listening on http://${host}:${server.port}`,
  );
} else {
  await esbuild.build(buildOptions);
}
