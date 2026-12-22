import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@kindle-clover/ui/styles.css";
import { PwaSupport } from "@kindle-clover/pwa/client";
import { pwaTheme } from "@kindle-clover/pwa/manifest";

export const metadata: Metadata = {
  title: "Kindle Clover Farm",
  description: "ระบบจัดการบ้านสวน Kindle Clover",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/pwa/icon-192.png", apple: "/pwa/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Clover Farm", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: pwaTheme.farm.color, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="th"><body><PwaSupport />{children}</body></html>;
}
