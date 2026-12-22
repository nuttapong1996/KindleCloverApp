import { z } from "zod";

const label = (message: string, max = 120) => z.string().trim().min(1, message).max(max, `กรอกได้ไม่เกิน ${max} ตัวอักษร`);
const decimal = (integerDigits: number, scale: number, message: string) => z.string().trim().regex(
  new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,${scale}})?$`), message,
);
const imageUrl = z.string().trim().max(2048, "URL ยาวเกิน 2,048 ตัวอักษร").refine(value => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}, "ระบุ URL รูปภาพแบบ HTTPS").transform(value => value || null).nullable().default(null);

export const catalogIdSchema = z.uuid("รหัสรายการไม่ถูกต้อง");

export const varietySchema = z.strictObject({
  cropName: label("กรอกชื่อพืช"),
  varietyName: label("กรอกชื่อสายพันธุ์"),
  harvestDays: z.number().int("ระบุจำนวนวันเป็นจำนวนเต็ม").min(1, "จำนวนวันต้องมากกว่า 0").max(2147483647, "จำนวนวันสูงเกินขอบเขต"),
});

export const plotSchema = z.strictObject({
  code: label("กรอกรหัสพื้นที่ปลูก", 64),
  method: z.enum(["SOIL", "HYDRO"], { error: "เลือกวิธีปลูก" }),
  active: z.boolean().default(true),
});

export const categorySchema = z.strictObject({
  name: label("กรอกชื่อหมวดหมู่"),
  active: z.boolean().default(true),
});

export const productSchema = z.strictObject({
  sku: label("กรอก SKU", 64),
  name: label("กรอกชื่อสินค้า"),
  categoryId: z.uuid("เลือกหมวดหมู่สินค้า"),
  baseUnit: z.enum(["PIECE", "BOX", "PACK", "KG"], { error: "เลือกหน่วยฐาน" }),
  priceThb: decimal(10, 6, "ราคาต้องเป็นตัวเลขตั้งแต่ 0 และทศนิยมไม่เกิน 6 ตำแหน่ง"),
  minStock: decimal(9, 3, "จำนวนขั้นต่ำต้องเป็นตัวเลขตั้งแต่ 0 และทศนิยมไม่เกิน 3 ตำแหน่ง").default("0"),
  imageUrl,
  active: z.boolean().default(true),
});

export type VarietyInput = z.infer<typeof varietySchema>;
export type PlotInput = z.infer<typeof plotSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type ProductInput = z.infer<typeof productSchema>;
