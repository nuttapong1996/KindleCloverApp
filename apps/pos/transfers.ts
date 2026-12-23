import { getDatabase } from "@kindle-clover/database";
import { posTransfers } from "@kindle-clover/database/transfers";

export function transfers() { return posTransfers(getDatabase()); }
