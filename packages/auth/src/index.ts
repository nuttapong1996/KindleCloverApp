import NextAuth from "next-auth";
import type { Application } from "@kindle-clover/shared";
import { buildAuthConfig, readAuthSettings } from "./config.ts";

export { readAuthSettings } from "./config.ts";

export function createApplicationAuth(application: Application) {
  return NextAuth(() => {
    const settings = readAuthSettings(application);
    // Auth.js uses AUTH_URL to construct canonical URLs behind a reverse proxy.
    // Each Next.js application runs in its own process.
    process.env.AUTH_URL = settings.origin;
    return buildAuthConfig(application, settings);
  });
}
