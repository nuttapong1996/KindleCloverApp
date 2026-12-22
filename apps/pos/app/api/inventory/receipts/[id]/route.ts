import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { inventory, inventoryAuth } from "../../../../../inventory";
export const dynamic = "force-dynamic";
export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return authenticatedJson(request, inventoryAuth, async () => inventory().receipt((await context.params).id));
}
