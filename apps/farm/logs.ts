import { getDatabase } from "@kindle-clover/database";
import { farmLogs } from "@kindle-clover/database/farm-logs";
import { readAuthSettings } from "@kindle-clover/auth";
import { getCurrentUser } from "./auth";
export const logs = () => farmLogs(getDatabase());
export const logsAuth = { getUser: getCurrentUser, origin: () => readAuthSettings("farm").origin };
