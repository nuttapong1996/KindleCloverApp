import { getDatabase } from "@kindle-clover/database";
import { farmCycles } from "@kindle-clover/database/cycles";
import { readAuthSettings } from "@kindle-clover/auth";
import { catalogHandlers } from "@kindle-clover/shared/catalog";
import { getCurrentUser } from "./auth";

export function cycles() { return farmCycles(getDatabase()); }
export const cycleApi = catalogHandlers({ getUser: getCurrentUser, origin: () => readAuthSettings("farm").origin, resource: cycles });
