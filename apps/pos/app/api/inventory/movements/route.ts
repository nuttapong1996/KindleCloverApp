import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { inventory, inventoryAuth } from "../../../../inventory";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, inventoryAuth, () => inventory().movements(new URL(request.url).searchParams.get("page") ?? 1)); }
