import { offlineDocument } from "@kindle-clover/pwa/offline";

export const dynamic = "force-static";

export function GET() {
  return new Response(offlineDocument("farm"), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });
}
