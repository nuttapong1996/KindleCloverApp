import { CatalogError } from "@kindle-clover/shared/catalog";
import { Prisma } from "../generated/client.ts";

// Use more precision than the largest stored numeric and round only at storage boundaries.
export const StockDecimal = Prisma.Decimal.clone({ precision: 50, rounding: Prisma.Decimal.ROUND_HALF_UP });

const maxQuantity = new StockDecimal("999999999.999");
const maxValue = new StockDecimal("999999999999999999.999999");
const maxAverage = new StockDecimal("999999999999.999999999999");

export function receiptLineValue(quantity: string, unitCost: string, allocatedCost: string) {
  return new StockDecimal(quantity).times(unitCost).plus(allocatedCost).toDecimalPlaces(6);
}

export function stockTotals(quantity: Prisma.Decimal, inventoryValue: Prisma.Decimal) {
  if (quantity.lt(0) || inventoryValue.lt(0) || quantity.gt(maxQuantity) || inventoryValue.gt(maxValue)) {
    throw new CatalogError(409, "จำนวนหรือมูลค่าสต๊อกเกินขอบเขตที่รองรับ");
  }
  if (quantity.isZero() && !inventoryValue.isZero()) throw new CatalogError(409, "มูลค่าสต๊อกต้องเป็นศูนย์เมื่อสินค้าเหลือศูนย์");
  const avgUnitCost = quantity.isZero() ? new StockDecimal(0) : new StockDecimal(inventoryValue).dividedBy(quantity).toDecimalPlaces(12);
  if (avgUnitCost.gt(maxAverage)) throw new CatalogError(409, "ต้นทุนเฉลี่ยต่อหน่วยเกินขอบเขตที่รองรับ");
  return { quantity: quantity.toFixed(3), inventoryValue: inventoryValue.toFixed(6), avgUnitCost: avgUnitCost.toFixed(12) };
}

// All inventory transactions acquire the same balance/product locks in UUID order.
export async function lockStockBalances(tx: Prisma.TransactionClient, productIds: string[]) {
  const products = [...new Set(productIds)].sort();
  const locked = [];
  for (const productId of products) {
    await tx.$queryRaw`SELECT id FROM pos.stock_balances WHERE product_id = ${productId}::uuid FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM pos.products WHERE id = ${productId}::uuid FOR UPDATE`;
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw new CatalogError(400, "ไม่พบสินค้าที่เลือก", { items: "ตรวจสอบ SKU ในรายการ" });
    let balance = await tx.stockBalance.findUnique({ where: { productId } });
    if (!balance) {
      const history = await tx.stockMovement.count({ where: { productId } }) + await tx.receiptItem.count({ where: { productId } }) + await tx.saleItem.count({ where: { productId } });
      if (history > 0) throw new CatalogError(409, "สินค้ามีประวัติแต่ไม่มียอดคงเหลือ กรุณาตรวจสอบข้อมูลสต๊อก");
      balance = await tx.stockBalance.create({ data: { productId } });
    }
    locked.push({ product, balance, quantity: new StockDecimal(balance.quantity), inventoryValue: new StockDecimal(balance.inventoryValue) });
  }
  return new Map(locked.map(item => [item.product.id, item]));
}
