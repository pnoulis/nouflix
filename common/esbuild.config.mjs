import assert from "node:assert/strict";
import * as esbuild from "esbuild";
import UnpluginTypia from "@typia/unplugin/esbuild";

const [input, output, tsconfig] = process.argv.slice(2);
assert(
  input && output && tsconfig,
  "Usage: node esbuild.config.mjs <input> <output> <tsconfig>",
);

const { MODE, ECMA_VERSION } = process.env;
assert(MODE, "Missing required environment variable MODE");
assert(ECMA_VERSION, "Missing required environment variable ECMA_VERSION");

const isProd = MODE === "production";

/** @type {import("esbuild").Plugin} */
const rewriteRelativeTsImports = {
  name: "rewrite-relative-ts-imports",
  setup(build) {
    build.onResolve({ filter: /^\./ }, (args) => {
      if (args.kind === "entry-point") return null;
      return {
        path: args.path.replace(/\.ts$/, ".js"),
        external: true,
      };
    });
  },
};

await esbuild.build({
  entryPoints: [input],
  outfile: output,
  bundle: true,
  packages: "external",
  platform: "neutral",
  mainFields: ["module", "main"],
  format: "esm",
  target: ECMA_VERSION,
  sourcemap: !isProd,
  minifySyntax: isProd,
  minifyWhitespace: isProd,
  legalComments: isProd ? "none" : "eof",
  tsconfig: tsconfig,
  define: {
    "process.env.MODE": JSON.stringify(MODE),
  },
  plugins: [UnpluginTypia({ tsconfig }), rewriteRelativeTsImports],
});
