import { z } from "zod";
import { dateOnly } from "@kindle-clover/shared/dates";

const calendarDate = z.string().refine(value => {
  try { dateOnly(value); return true; } catch { return false; }
}, "ระบุวันที่ที่ถูกต้อง");
const optionalDate = z.union([calendarDate, z.literal(""), z.null()]).transform(value => value || null).default(null);
const fields = {
  varietyId: z.uuid("เลือกสายพันธุ์").transform(value => value.toLowerCase()),
  plotId: z.uuid("เลือกพื้นที่ปลูก").transform(value => value.toLowerCase()),
  plannedOn: calendarDate,
  sownOn: optionalDate,
  transplantedOn: optionalDate,
  expectedHarvestOverride: optionalDate,
  closedOn: optionalDate,
};

export const cycleSchema = z.strictObject(fields);
export const createCycleSchema = z.strictObject({ ...fields, requestId: z.uuid("รหัสคำขอไม่ถูกต้อง").transform(value => value.toLowerCase()) });
export type CycleInput = z.infer<typeof cycleSchema>;
