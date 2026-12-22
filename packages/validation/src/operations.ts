import { z } from "zod";
import { dateOnly } from "@kindle-clover/shared/dates";
import { baseUnitSchema } from "./inventory.ts";

const uuid = z.uuid().transform(value => value.toLowerCase());
const decimal = (digits: number, scale: number) => z.string().trim().regex(new RegExp(`^\\d{1,${digits}}(?:\\.\\d{1,${scale}})?$`), "ระบุตัวเลขและทศนิยมให้ถูกต้อง")
  .transform(value => value.replace(/^0+(?=\d)/, "").replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
const optionalDecimal = (digits: number, scale: number) => z.union([decimal(digits, scale), z.literal(""), z.null()]).transform(value => value || null).default(null);
const note = z.string().trim().max(250).transform(value => value || null).nullable().default(null);
const date = z.string().refine(value => { try { dateOnly(value); return true; } catch { return false; } }, "วันที่ไม่ถูกต้อง");
const logFields = { requestId: uuid, cycleId: uuid, onDate: date, note };
export const activitySchema = z.strictObject({
  ...logFields, kind: z.enum(["WATERING", "FERTILIZING", "PH_EC", "OTHER"]),
  ph: optionalDecimal(2, 2).refine(value => value === null || Number(value) <= 14, "pH ต้องอยู่ระหว่าง 0–14"),
  ecMsCm: optionalDecimal(5, 3), fertilizerNote: note,
});
export const farmCostSchema = z.strictObject({
  ...logFields, category: z.enum(["MATERIAL", "WATER", "ELECTRICITY", "TRANSPORT"]),
  amountThb: decimal(10, 2).refine(value => value !== "0", "ต้นทุนต้องมากกว่า 0"),
});
export const channelSchema = z.strictObject({
  name: z.string().trim().min(1).max(120), active: z.boolean(),
  feeType: z.union([z.enum(["PERCENT", "FIXED"]), z.literal(""), z.null()]).transform(value => value || null),
  feeRate: optionalDecimal(8, 4),
}).refine(value => value.feeType === null ? value.feeRate === null : value.feeRate !== null && (value.feeType !== "PERCENT" || Number(value.feeRate) <= 100), { path: ["feeRate"], message: "ตรวจประเภทและอัตราค่าธรรมเนียม (เปอร์เซ็นต์ไม่เกิน 100)" });
export const checkoutSchema = z.strictObject({
  requestId: uuid, channelId: uuid, discount: decimal(10, 2), feeOverride: optionalDecimal(10, 2),
  method: z.enum(["CASH", "TRANSFER"]), tenderedAmount: optionalDecimal(10, 2), reference: note,
  confirmed: z.literal(true),
  items: z.array(z.strictObject({
    productId: uuid, baseUnit: baseUnitSchema, quantity: decimal(9, 3).refine(value => value !== "0"),
    expectedPrice: decimal(10, 6),
  })).min(1).max(200).refine(items => new Set(items.map(item => item.productId)).size === items.length, "SKU ซ้ำในตะกร้า"),
}).refine(value => value.method === "CASH" ? value.tenderedAmount !== null : value.tenderedAmount === null, { path: ["tenderedAmount"], message: "ตรวจจำนวนเงินสดรับ" });
