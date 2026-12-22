import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { adjustments } from "../../../../finances";
import { inventoryAuth } from "../../../../inventory";
export const dynamic = "force-dynamic";
export function POST(request: Request) {
  return authenticatedJson(request, inventoryAuth, ({ input, userId }) => adjustments().create(input, userId), 201);
}
