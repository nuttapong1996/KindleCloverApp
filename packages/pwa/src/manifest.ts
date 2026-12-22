import type { MetadataRoute } from "next";
import { applications, type Application } from "@kindle-clover/shared";

export const pwaTheme = {
  farm: { color: "#326444", background: "#f1f5ed" },
  pos: { color: "#71542f", background: "#f5f1e9" },
} as const;

export const pwaAssets = [
  { path: "/offline.html", contentType: "text/html" },
  { path: "/pwa/icon-192.png", contentType: "image/png" },
  { path: "/pwa/icon-512.png", contentType: "image/png" },
  { path: "/pwa/apple-touch-icon.png", contentType: "image/png" },
] as const;

export function applicationManifest(application: Application): MetadataRoute.Manifest {
  const details = applications[application];
  const theme = pwaTheme[application];
  return {
    id: "/?app=" + application,
    name: `Kindle Clover ${details.name}`,
    short_name: `Clover ${details.name}`,
    description: details.description,
    lang: "th",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: theme.color,
    background_color: theme.background,
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
