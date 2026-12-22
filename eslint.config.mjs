import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { settings: { next: { rootDir: ["apps/farm/", "apps/pos/"] } } },
  globalIgnores(["**/.next/**", "**/next-env.d.ts", "**/dist/**", "**/coverage/**", "packages/database/src/generated/**"]),
]);
