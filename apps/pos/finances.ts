import { getDatabase } from "@kindle-clover/database";
import { posAdjustments } from "@kindle-clover/database/adjustments";
import { posFinances } from "@kindle-clover/database/finances";
export const adjustments = () => posAdjustments(getDatabase());
export const finances = () => posFinances(getDatabase());
