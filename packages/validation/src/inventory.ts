import { z } from "zod";

const decimal = (integerDigits: number, scale: number, message: string) => z.string().trim().regex(new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,${scale}})?$`), message);
export const baseUnitSchema = z.enum(["PIECE", "BOX", "PACK", "KG"], { error: "หน่วยฐานไม่ถูกต้อง" });
export const receiptLineSchema = z.strictObject({
  productId: z.uuid("เลือกสินค้า").transform(value => value.toLowerCase()),
  baseUnit: baseUnitSchema,
  quantity: decimal(9, 3, "จำนวนต้องเป็นตัวเลข ทศนิยมไม่เกิน 3 ตำแหน่ง").refine(value => /[1-9]/.test(value), "จำนวนต้องมากกว่า 0"),
  unitCost: decimal(10, 6, "ต้นทุนต่อหน่วยต้องไม่ติดลบ ทศนิยมไม่เกิน 6 ตำแหน่ง"),
  allocatedCost: decimal(10, 2, "ค่าใช้จ่ายจัดสรรต้องไม่ติดลบ ทศนิยมไม่เกิน 2 ตำแหน่ง").default("0"),
});
export const receiptSchema = z.strictObject({
  requestId: z.uuid("รหัสคำขอไม่ถูกต้อง").transform(value => value.toLowerCase()),
  receivedAt: z.iso.datetime({ offset: true, error: "ระบุวันและเวลารับสินค้า" }),
  source: z.enum(["PURCHASE", "SELF_PRODUCED"], { error: "เลือกแหล่งที่มาของสินค้า" }),
  reference: z.string().trim().max(250, "ข้อมูลอ้างอิงยาวเกิน 250 ตัวอักษร").transform(value => value || null).nullable().default(null),
  items: z.array(receiptLineSchema).min(1, "เพิ่มสินค้าอย่างน้อย 1 รายการ"),
});
export const pageSchema = z.coerce.number().int().min(1).max(1000000);
export type ReceiptInput = z.infer<typeof receiptSchema>;

export const farmTransferSchema = z.strictObject({
  requestId: z.uuid().transform(value => value.toLowerCase()),
  cycleId: z.uuid().transform(value => value.toLowerCase()),
  productId: z.uuid().transform(value => value.toLowerCase()),
  quantityKg: receiptLineSchema.shape.quantity,
  expectedUnitCost: receiptLineSchema.shape.unitCost,
});
