import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { inventoryAuth } from "../../../../../inventory";
import { bakery } from "../../../../../bakery";

export const dynamic = "force-dynamic";
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return authenticatedJson(request, inventoryAuth, async ({ input }) => bakery().setRecipeStatus((await params).id, input));
}
