import { createHash } from "node:crypto";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { farmTransferSchema, catalogIdSchema, pageSchema } from "@kindle-clover/validation";
import { Prisma, type PrismaClient, type FarmTransfer } from "../generated/client.ts";
import { parseCatalogInput } from "../catalog/common.ts";
import { writeReceipt } from "./inventory.ts";
import { StockDecimal } from "./stock.ts";

type Source = { id: string; label: string; usable_kg: Prisma.Decimal; unit_cost: Prisma.Decimal; remaining_kg: Prisma.Decimal };

function dto(row: FarmTransfer) {
  return {
    requestId: row.id, cycleId: row.cycleId, productId: row.productId,
    quantityKg: row.quantityKg.toFixed(), expectedUnitCost: row.expectedUnitCost.toFixed(),
    status: row.status, receiptId: row.receiptId, error: row.error, createdAt: row.createdAt.toISOString(),
  };
}

export function posTransfers(db: PrismaClient) {
  return {
    async sources() {
      const rows = await db.$queryRaw<Source[]>`
        SELECT s.*, s.usable_kg - coalesce(t.transferred, 0) AS remaining_kg
        FROM pos.farm_transfer_sources s
        LEFT JOIN (
          SELECT cycle_id, sum(quantity_kg) AS transferred FROM pos.farm_transfers
          WHERE status = 'COMPLETED' GROUP BY cycle_id
        ) t ON t.cycle_id = s.id
        ORDER BY s.closed_on DESC, s.id
      `;
      return rows.map(row => ({
        id: row.id, label: row.label, usableKg: row.usable_kg.toFixed(),
        remainingKg: row.remaining_kg.toFixed(), unitCost: row.unit_cost.toFixed(6),
      }));
    },
    async history(pageInput: unknown = 1) {
      const page = parseCatalogInput(pageSchema, pageInput);
      const [total, rows] = await Promise.all([
        db.farmTransfer.count(),
        db.farmTransfer.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 30, take: 30 }),
      ]);
      return { page, pageSize: 30, total, items: rows.map(dto) };
    },
    async create(input: unknown, userId: string) {
      const data = parseCatalogInput(farmTransferSchema, input);
      const actorId = parseCatalogInput(catalogIdSchema, userId);
      const quantity = new StockDecimal(data.quantityKg);
      const expectedCost = new StockDecimal(data.expectedUnitCost);
      // Persist the request before processing; a crash leaves a resumable PENDING row.
      await db.$executeRaw`
        INSERT INTO pos.farm_transfers (id, cycle_id, product_id, quantity_kg, expected_unit_cost, created_by_id)
        VALUES (${data.requestId}::uuid, ${data.cycleId}::uuid, ${data.productId}::uuid, ${quantity.toFixed()}::numeric, ${expectedCost.toFixed()}::numeric, ${actorId}::uuid)
        ON CONFLICT (id) DO NOTHING
      `;
      const original = await db.farmTransfer.findUniqueOrThrow({ where: { id: data.requestId } });
      if (original.cycleId !== data.cycleId || original.productId !== data.productId ||
          !original.quantityKg.eq(quantity) || !original.expectedUnitCost.eq(expectedCost)) {
        throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับการโอนอื่นแล้ว");
      }
      try {
        const result = await db.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM pos.farm_transfers WHERE id = ${data.requestId}::uuid FOR UPDATE`;
          const row = await tx.farmTransfer.findUniqueOrThrow({ where: { id: data.requestId } });
          if (row.status !== "PENDING") return row;
          const fail = (error: string) => tx.farmTransfer.update({ where: { id: row.id }, data: { status: "FAILED", error } });
          const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pos.lock_farm_transfer_cycle(${row.cycleId}::uuid) AS locked`;
          if (!lock?.locked) return fail("เลือกเฉพาะรอบปลูกที่ปิดแล้ว");
          const [source] = await tx.$queryRaw<Source[]>`SELECT * FROM pos.farm_transfer_sources WHERE id = ${row.cycleId}::uuid`;
          if (!source) return fail("รอบปลูกไม่มีผลผลิตใช้ได้");
          if (!source.unit_cost.eq(row.expectedUnitCost)) return fail("ต้นทุนต่อกิโลกรัมเปลี่ยนแปลง กรุณาตรวจสอบข้อมูลใหม่");
          const transferred = await tx.farmTransfer.aggregate({ where: { cycleId: row.cycleId, status: "COMPLETED" }, _sum: { quantityKg: true } });
          const remaining = new StockDecimal(source.usable_kg).minus(transferred._sum.quantityKg ?? 0);
          if (quantity.gt(remaining)) return fail("ผลผลิตคงเหลือไม่เพียงพอสำหรับการโอน");
          const product = await tx.product.findUnique({ where: { id: row.productId } });
          if (!product || !product.active || product.baseUnit !== "KG") return fail("เลือก SKU ที่เปิดขายและมีหน่วยฐานเป็นกิโลกรัม");
          const requestHash = createHash("sha256").update("FARM_TRANSFER:" + row.id).digest("hex");
          const receipt = await writeReceipt(tx, {
            receivedAt: new Date().toISOString(), source: "FARM_TRANSFER", reference: `Farm cycle ${row.cycleId}`,
            items: [{ productId: row.productId, baseUnit: "KG", quantity: quantity.toFixed(), unitCost: expectedCost.toFixed(), allocatedCost: "0" }],
          }, row.id, requestHash, row.createdById);
          return tx.farmTransfer.update({ where: { id: row.id }, data: { status: "COMPLETED", receiptId: receipt.id } });
        }, { maxWait: 10_000, timeout: 30_000 });
        if (result.status === "FAILED") throw new CatalogError(409, result.error!);
        return dto(result);
      } catch (error) {
        // Receipt/stock validation errors roll back every stock write. Record terminal
        // business failures only; infrastructure failures retain PENDING for retry.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          error = new CatalogError(409, "รหัสรับสินค้าซ้ำ");
        }
        if (error instanceof CatalogError) {
          await db.farmTransfer.updateMany({ where: { id: original.id, status: "PENDING" }, data: { status: "FAILED", error: error.message } });
          const current = await db.farmTransfer.findUniqueOrThrow({ where: { id: original.id } });
          if (current.status === "COMPLETED") return dto(current);
        }
        throw error;
      }
    },
  };
}
