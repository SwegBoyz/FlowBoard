import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    ...next.configs["core-web-vitals"],
  },
  {
    files: ["**/*.{ts,tsx}"],
    ...reactHooks.configs.flat.recommended,
  },
  globalIgnores([
    ".pnpm-store/**",
    ".next/**",
    "out/**",
    "coverage/**",
    "src/generated/**",
    "next-env.d.ts",
    "work/**",
  ]),
]);
