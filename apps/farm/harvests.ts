import { getDatabase } from "@kindle-clover/database";
import { farmHarvests } from "@kindle-clover/database/harvests";
export const harvests = () => farmHarvests(getDatabase());
