import { authenticatedJson } from "@kindle-clover/shared/catalog";
import { tasks } from "../../../../tasks";
import { logsAuth } from "../../../../logs";
export function PUT(request: Request, context: { params: Promise<{ id: string }> }) { return authenticatedJson(request, logsAuth, async ({ input }) => tasks().update((await context.params).id, input)); }
