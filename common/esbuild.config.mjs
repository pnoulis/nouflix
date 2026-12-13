import * as esbuild from "esbuild";
import UnpluginTypia from "@typia/unplugin/esbuild";

const [input, output, tsconfig] = process.argv.slice(2);
const isProd = (process.env.MODE || "development") === "production";

if (!input || !output) {
  console.error("Usage: node esbuild.config.mjs <input> <output> <tsconfig>");
  process.exit(1);
}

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
  target: "esnext",
  sourcemap: !isProd,
  tsconfig: tsconfig,
  plugins: [UnpluginTypia({ tsconfig }), rewriteRelativeTsImports],
});
