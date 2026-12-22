import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { logs, logsAuth } from "../../../logs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, logsAuth, () => logs().costs.list()); }
export function POST(request: Request) { return authenticatedJson(request, logsAuth, ({ input, userId }) => logs().costs.create(input, userId), 201); }
