import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { finances } from "../../../finances";
import { inventoryAuth } from "../../../inventory";
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return authenticatedJson(request, inventoryAuth, () => finances().report({ from: params.get("from"), to: params.get("to") }));
}
