import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { sales, salesAuth } from "../../../sales";
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return authenticatedJson(request, salesAuth, () => sales().history(Object.fromEntries(new URL(request.url).searchParams)));
}
export function POST(request: Request) { return authenticatedJson(request, salesAuth, ({ input, userId }) => sales().checkout(input, userId), 201); }
