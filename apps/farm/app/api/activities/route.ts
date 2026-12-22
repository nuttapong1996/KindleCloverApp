import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { logs, logsAuth } from "../../../logs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, logsAuth, () => logs().activities.list()); }
export function POST(request: Request) { return authenticatedJson(request, logsAuth, ({ input, userId }) => logs().activities.create(input, userId), 201); }
