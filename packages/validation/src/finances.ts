import { z } from "zod";
import { baseUnitSchema } from "./inventory.ts";
import { dateOnly } from "@kindle-clover/shared/dates";

const uuid = z.uuid().transform(value => value.toLowerCase());
const date = z.iso.date().refine(value => {
  try { dateOnly(value); return true; } catch { return false; }
});
const positive = (digits: number, scale: number) => z.string().trim()
  .regex(new RegExp(`^\\d{1,${digits}}(?:\\.\\d{1,${scale}})?$`))
  .refine(value => /[1-9]/.test(value), "จำนวนต้องมากกว่า 0");

export const adjustmentSchema = z.strictObject({
  requestId: uuid, productId: uuid, baseUnit: baseUnitSchema,
  kind: z.enum(["INCREASE", "DECREASE", "WASTE"]),
  quantity: positive(9, 3),
  unitCost: z.string().trim().regex(/^\d{1,10}(?:\.\d{1,6})?$/).nullable(),
  reason: z.string().trim().min(1).max(500),
}).refine(data => (data.kind === "INCREASE") === (data.unitCost !== null), {
  path: ["unitCost"], message: "ระบุต้นทุนสำหรับยอดปรับเพิ่มเท่านั้น",
});

export const cashEntrySchema = z.strictObject({
  requestId: uuid, direction: z.enum(["INCOME", "EXPENSE"]),
  category: z.string().trim().min(1).max(100),
  amount: positive(10, 2), onDate: date,
  note: z.string().trim().max(500).transform(value => value || null).nullable().default(null),
});

export const reportRangeSchema = z.strictObject({ from: date, to: date })
  .refine(value => value.from <= value.to, { path: ["to"], message: "ช่วงวันที่ไม่ถูกต้อง" });
