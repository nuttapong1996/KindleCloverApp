import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { tasks } from "../../../tasks";
import { logsAuth } from "../../../logs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return authenticatedJson(request, logsAuth, () => tasks().list(new URL(request.url).searchParams.get("month") ?? undefined)); }
export function POST(request: Request) { return authenticatedJson(request, logsAuth, ({ input }) => tasks().create(input), 201); }
