import { readAuthSettings } from "@kindle-clover/auth";
import { getDatabase } from "@kindle-clover/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    readAuthSettings("farm");
    await getDatabase().$queryRaw`SELECT 1 FROM shared.users LIMIT 1`;
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
