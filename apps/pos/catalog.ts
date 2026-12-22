import { getDatabase } from "@kindle-clover/database";
import { posCatalog } from "@kindle-clover/database/pos-catalog";
import { readAuthSettings } from "@kindle-clover/auth";
import { catalogHandlers } from "@kindle-clover/shared/catalog";
import { getCurrentUser } from "./auth";

export function catalog() {
  return posCatalog(getDatabase());
}

export function catalogApi(resource: keyof ReturnType<typeof catalog>) {
  return catalogHandlers({
    getUser: getCurrentUser,
    origin: () => readAuthSettings("pos").origin,
    resource: () => catalog()[resource],
  });
}
