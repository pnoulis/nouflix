import { defineConfig } from "eslint/config";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
import html from "@html-eslint/eslint-plugin";
import eslintConfigPrettier from "eslint-config-prettier";

export default defineConfig([
  // Ignore files
  {
    ignores: ["dist/**", "build/**", "node_modules/**", "tests/**"],
  },

  // Lint JavaScript
  {
    files: ["**/*.{js,mjs,cjs}"],
    plugins: { js },
    extends: ["js/recommended"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },

  // Lint TypeScript
  {
    files: ["**/*.{ts,mts,cts}"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { ignoreRestSiblings: true },
      ],
    },
  },

  // Lint HTML
  {
    files: ["**/*.html"],
    plugins: { html },
    language: "html/html",
    extends: ["html/recommended"],
    rules: {
      // Formatting delegated to Prettier
      "html/require-closing-tags": "off",
      "html/attrs-newline": "off",
      "html/class-spacing": "off",
      "html/element-newline": "off",
      "html/id-naming-convention": "off",
      "html/indent": "off",
      "html/lowercase": "off",
      "html/no-extra-spacing-tags": "off",
      "html/no-extra-spacing-text": "off",
      "html/no-multiple-empty-lines": "off",
      "html/quotes": "off",
      "html/sort-attrs": "off",
    },
  },

  // Formatting delegated to Prettier
  eslintConfigPrettier,
]);
