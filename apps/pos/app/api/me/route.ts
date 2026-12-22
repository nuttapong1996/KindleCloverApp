import { getCurrentUser } from "../../../auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  const headers = { "Cache-Control": "private, no-store" };
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401, headers });
  return Response.json({ user }, { headers });
}
