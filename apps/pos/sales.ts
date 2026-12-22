import { getDatabase } from "@kindle-clover/database";
import { posSales } from "@kindle-clover/database/sales";
import { readAuthSettings } from "@kindle-clover/auth";
import { getCurrentUser } from "./auth";
import { catalogHandlers } from "@kindle-clover/shared/catalog";
export const sales = () => posSales(getDatabase());
export const salesAuth = { getUser: getCurrentUser, origin: () => readAuthSettings("pos").origin };
export const channelApi = catalogHandlers({ ...salesAuth, resource: () => sales().channels });
