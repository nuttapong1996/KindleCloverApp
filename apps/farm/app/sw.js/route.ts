import { serviceWorkerScript } from "@kindle-clover/pwa/worker";

export const dynamic = "force-dynamic";

export function GET() {
  return new Response(serviceWorkerScript("farm"), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Service-Worker-Allowed": "/",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; connect-src 'self'",
    },
  });
}
