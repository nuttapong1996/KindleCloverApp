import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { sales, salesAuth } from "../../../../../sales";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) { return authenticatedJson(request, salesAuth, async ({ input, userId }) => sales().voidBill((await context.params).id, input, userId), 201); }
