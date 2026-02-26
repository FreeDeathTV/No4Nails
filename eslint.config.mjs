import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

/**
 * ESLINT CONFIGURATION
 * Location: eslint.config.mjs
 * Authority: AI-CONTRACT.md (Code Standards)
 * Logic: Supports PGlite type declarations and enforces TNR naming/export rules.
 */

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // TNR Custom Rules (Zero Tolerance)
    rules: {
      "no-console": "error", // Use project logger only
      "@typescript-eslint/no-explicit-any": "error", // No any types
      "import/no-anonymous-default-export": "error", // Named exports only
      "react/display-name": "off",
    },
  },
  {
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "node_modules/**",
      // "next-env.d.ts" is REMOVED from ignores to allow PGlite/WASM type resolution
    ],
  },
];

export default eslintConfig;