import { createHash } from "node:crypto";
import { adjustmentSchema, catalogIdSchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";
import { lockStockBalances, StockDecimal, stockTotals } from "./stock.ts";

export function posAdjustments(db: PrismaClient) {
  return {
    async create(input: unknown, actor: string) {
      const { requestId, ...data } = parseCatalogInput(adjustmentSchema, input);
      const createdById = parseCatalogInput(catalogIdSchema, actor);
      const amount = new StockDecimal(data.quantity);
      const unitCost = data.unitCost === null ? null : new StockDecimal(data.unitCost);
      const requestHash = createHash("sha256").update(JSON.stringify({
        ...data, quantity: amount.toFixed(), unitCost: unitCost?.toFixed() ?? null,
      })).digest("hex");
      const where = { sourceType_sourceId_sourceLine: { sourceType: "ADJUSTMENT", sourceId: requestId, sourceLine: 0 } };
      const replay = (row: { id: string; requestHash: string | null }) => {
        if (row.requestHash !== requestHash) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับรายการอื่นแล้ว");
        return { id: row.id };
      };
      const previous = await db.stockMovement.findUnique({ where });
      if (previous) return replay(previous);
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            const stock = (await lockStockBalances(tx, [data.productId])).get(data.productId)!;
            const original = await tx.stockMovement.findUnique({ where });
            if (original) return replay(original);
            if (stock.product.baseUnit !== data.baseUnit) throw new CatalogError(409, "หน่วยฐานเปลี่ยน กรุณาโหลดข้อมูลใหม่");
            const increasing = data.kind === "INCREASE";
            if (!increasing && amount.gt(stock.quantity)) throw new CatalogError(409, "จำนวนคงเหลือไม่เพียงพอ");
            const quantityDelta = increasing ? amount : amount.negated();
            const valueDelta = increasing
              ? amount.times(unitCost!).toDecimalPlaces(6)
              : (amount.eq(stock.quantity) ? stock.inventoryValue : stock.inventoryValue.times(amount).div(stock.quantity).toDecimalPlaces(6)).negated();
            const totals = stockTotals(stock.quantity.plus(quantityDelta), stock.inventoryValue.plus(valueDelta));
            const movement = await tx.stockMovement.create({ data: {
              productId: data.productId, type: data.kind === "WASTE" ? "WASTE" : "ADJUSTMENT",
              quantityDelta, valueDelta, sourceType: "ADJUSTMENT", sourceId: requestId, sourceLine: 0,
              requestId, requestHash, reason: data.reason, createdById,
            } });
            await tx.stockBalance.update({ where: { productId: data.productId }, data: totals });
            if (!increasing && stock.product.active && new StockDecimal(totals.quantity).lte(stock.product.minStock)) {
              await tx.notificationOutbox.create({ data: { kind: "LOW_STOCK", deduplicationKey: `LOW_STOCK:ADJUSTMENT:${movement.id}`,
                payload: { productId: stock.product.id, sku: stock.product.sku, quantity: totals.quantity, minStock: stock.product.minStock.toFixed() } } });
            }
            return { id: movement.id };
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const original = await db.stockMovement.findUnique({ where });
            if (original) return replay(original);
          }
          throw error;
        }
      }, "รายการปรับสต๊อกซ้ำ");
    },
  };
}
