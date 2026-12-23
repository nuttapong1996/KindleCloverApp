import { getDatabase } from "@kindle-clover/database";
import { posBakery } from "@kindle-clover/database/bakery";

export function bakery() { return posBakery(getDatabase()); }
