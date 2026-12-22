import { getDatabase } from "@kindle-clover/database";
import { farmTasks } from "@kindle-clover/database/tasks";
export const tasks = () => farmTasks(getDatabase());
