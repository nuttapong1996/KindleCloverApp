import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { sales, salesAuth } from "../../../../sales";
export const dynamic = "force-dynamic";
export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return authenticatedJson(request, salesAuth, async () => sales().bill((await context.params).id));
}
