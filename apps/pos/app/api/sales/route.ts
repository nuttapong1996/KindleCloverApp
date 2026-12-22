import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { sales, salesAuth } from "../../../sales";
export function POST(request: Request) { return authenticatedJson(request, salesAuth, ({ input, userId }) => sales().checkout(input, userId), 201); }
