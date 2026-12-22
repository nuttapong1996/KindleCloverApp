import { getDatabase } from "@kindle-clover/database";
import { farmCatalog } from "@kindle-clover/database/farm-catalog";
import { readAuthSettings } from "@kindle-clover/auth";
import { catalogHandlers } from "@kindle-clover/shared/catalog";
import { getCurrentUser } from "./auth";

export function catalog() {
  return farmCatalog(getDatabase());
}

export function catalogApi(resource: keyof ReturnType<typeof catalog>) {
  return catalogHandlers({
    getUser: getCurrentUser,
    origin: () => readAuthSettings("farm").origin,
    resource: () => catalog()[resource],
  });
}
