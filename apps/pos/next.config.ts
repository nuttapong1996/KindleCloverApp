import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";

loadEnv({ path: resolve(process.cwd(), "../../.env"), quiet: true });

export default function config(phase: string): NextConfig {
  return {
    output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
    outputFileTracingRoot: resolve(process.cwd(), "../.."),
    turbopack: phase === PHASE_DEVELOPMENT_SERVER
      ? { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } } }
      : undefined,
    async headers() {
      const noStore = [{ key: "Cache-Control", value: "private, no-store" }];
      return ["/", "/login", "/more", "/products", "/categories", "/inventory/:path*", "/bakery", "/bakery/:path*", "/channels", "/finances", "/reports", "/sales", "/sales/:path*", "/api/:path*"].map(source => ({ source, headers: noStore }));
    },
    transpilePackages: ["@kindle-clover/shared", "@kindle-clover/ui", "@kindle-clover/validation", "@kindle-clover/auth", "@kindle-clover/database", "@kindle-clover/pwa"],
  };
}
