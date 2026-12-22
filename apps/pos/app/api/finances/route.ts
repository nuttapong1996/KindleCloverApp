import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { finances } from "../../../finances";
import { inventoryAuth } from "../../../inventory";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, inventoryAuth, () => finances().list()); }
export function POST(request: Request) {
  return authenticatedJson(request, inventoryAuth, ({ input, userId }) => finances().create(input, userId), 201);
}
