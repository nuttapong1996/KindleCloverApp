import { getDatabase } from "@kindle-clover/database";
import { posInventory } from "@kindle-clover/database/inventory";
import { readAuthSettings } from "@kindle-clover/auth";
import { getCurrentUser } from "./auth";

export function inventory() { return posInventory(getDatabase()); }
export const inventoryAuth = { getUser: getCurrentUser, origin: () => readAuthSettings("pos").origin };
