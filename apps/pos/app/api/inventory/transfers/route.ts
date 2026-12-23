import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { inventoryAuth } from "../../../../inventory";
import { transfers } from "../../../../transfers";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return authenticatedJson(request, inventoryAuth, async () => ({
    sources: await transfers().sources(),
    history: await transfers().history(new URL(request.url).searchParams.get("page") ?? 1),
  }));
}
export function POST(request: Request) {
  return authenticatedJson(request, inventoryAuth, ({ input, userId }) => transfers().create(input, userId), 201);
}
