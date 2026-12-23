import { z } from "zod";
import { baseUnitSchema, receiptLineSchema } from "./inventory.ts";

const uuid = z.uuid().transform(value => value.toLowerCase());
const quantity = receiptLineSchema.shape.quantity;
const nonnegativeQuantity = z.string().trim().regex(/^\d{1,9}(?:\.\d{1,3})?$/);
const cost = z.string().trim().regex(/^\d{1,10}(?:\.\d{1,2})?$/).default("0");

export const recipeSchema = z.strictObject({
  requestId: uuid,
  name: z.string().trim().min(1).max(150),
  kind: z.enum(["BAKERY", "PACKAGING"]).default("BAKERY"),
  outputProductId: uuid,
  outputUnit: baseUnitSchema,
  expectedYield: quantity,
  ingredients: z.array(z.strictObject({
    productId: uuid, baseUnit: baseUnitSchema, quantity,
  })).min(1).max(100),
}).refine(data => new Set(data.ingredients.map(item => item.productId)).size === data.ingredients.length, {
  path: ["ingredients"], message: "วัตถุดิบแต่ละ SKU ต้องอยู่ในสูตรเพียงครั้งเดียว",
}).refine(data => data.ingredients.every(item => item.productId !== data.outputProductId), {
  path: ["ingredients"], message: "วัตถุดิบและสินค้าปลายทางต้องเป็นคนละ SKU",
});

export const recipeStatusSchema = z.strictObject({ active: z.boolean() });
export const productionSchema = z.strictObject({
  requestId: uuid, recipeId: uuid, runs: z.number().int().min(1).max(100000),
  goodQuantity: nonnegativeQuantity, lostQuantity: nonnegativeQuantity,
  suppliesCost: cost, waterCost: cost, electricityCost: cost, transportCost: cost, packagingCost: cost,
}).refine(data => /[1-9]/.test(data.goodQuantity + data.lostQuantity), { message: "ระบุผลผลิตดีหรือเสียอย่างน้อยหนึ่งรายการ" });
