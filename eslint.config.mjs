import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const baseDirectory = dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({ baseDirectory });

export default [
  ...compat.extends("next/core-web-vitals"),
  {
    files: ["packages/**/*.ts", "apps/ingest-worker/**/*.ts"],
    settings: {
      react: { version: "19.1.1" },
    },
    rules: {
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  {
    ignores: ["**/.next/**", "**/.next-*/**", "**/node_modules/**"],
  },
];
