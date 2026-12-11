import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const noServerImport = {
  group: ["@/server", "@/server/**"],
  message: "FSD UI layers must not import from src/server/.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/shared/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          noServerImport,
          { group: ["@/entities", "@/entities/**", "@/features", "@/features/**", "@/widgets", "@/widgets/**", "@/views", "@/views/**", "@/app", "@/app/**"], message: "shared must not depend on upper layers." },
        ],
      }],
    },
  },
  {
    files: ["src/entities/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          noServerImport,
          { group: ["@/features", "@/features/**", "@/widgets", "@/widgets/**", "@/views", "@/views/**", "@/app", "@/app/**"], message: "entities must not depend on upper layers." },
        ],
      }],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          noServerImport,
          { group: ["@/widgets", "@/widgets/**", "@/views", "@/views/**", "@/app", "@/app/**"], message: "features must not depend on upper layers." },
        ],
      }],
    },
  },
  {
    files: ["src/widgets/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          noServerImport,
          { group: ["@/views", "@/views/**", "@/app", "@/app/**"], message: "widgets must not depend on upper layers." },
        ],
      }],
    },
  },
  {
    files: ["src/views/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          noServerImport,
          { group: ["@/app", "@/app/**"], message: "views must not depend on app." },
        ],
      }],
    },
  },
  {
    files: ["src/app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["@/server/db", "@/server/db/**"], message: "app must access DB via server services, not src/server/db directly." },
        ],
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
