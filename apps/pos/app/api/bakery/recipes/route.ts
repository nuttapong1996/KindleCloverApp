import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { inventoryAuth } from "../../../../inventory";
import { bakery } from "../../../../bakery";

export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, inventoryAuth, () => bakery().recipes()); }
export function POST(request: Request) { return authenticatedJson(request, inventoryAuth, ({ input }) => bakery().createRecipe(input), 201); }
