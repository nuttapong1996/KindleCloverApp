import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { harvests } from "../../../harvests";
import { logsAuth } from "../../../logs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, logsAuth, () => harvests().list()); }
export function POST(request: Request) { return authenticatedJson(request, logsAuth, ({ input, userId }) => harvests().create(input, userId), 201); }
