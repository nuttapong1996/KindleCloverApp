import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { inventoryAuth } from "../../../../inventory";
import { bakery } from "../../../../bakery";

export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, inventoryAuth, () => bakery().batches(new URL(request.url).searchParams.get("page") ?? 1)); }
export function POST(request: Request) { return authenticatedJson(request, inventoryAuth, ({ input, userId }) => bakery().produce(input, userId), 201); }
