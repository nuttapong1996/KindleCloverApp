import { createHash } from "node:crypto";
import { catalogIdSchema, pageSchema, receiptSchema, type ReceiptInput } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { bangkokDate } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";
import { lockStockBalances, receiptLineValue, stockTotals, StockDecimal } from "./stock.ts";

const receiptInclude = { items: { orderBy: { lineNo: "asc" as const } }, createdBy: { select: { displayName: true } } };
type ReceiptRow = Prisma.ReceiptGetPayload<{ include: typeof receiptInclude }>;
const PAGE_SIZE = 30;

function receiptDto(receipt: ReceiptRow) {
  const items = receipt.items.map(item => ({
    id: item.id, lineNo: item.lineNo, productId: item.productId, sku: item.skuSnapshot,
    name: item.productNameSnapshot, baseUnit: item.unitSnapshot, quantity: item.quantity.toString(),
    unitCost: item.unitCost.toString(), allocatedCost: item.allocatedCost.toString(),
    lineValue: receiptLineValue(item.quantity.toString(), item.unitCost.toString(), item.allocatedCost.toString()).toFixed(6),
  }));
  return {
    id: receipt.id, receiptNo: receipt.receiptNo, source: receipt.source, reference: receipt.reference,
    receivedAt: receipt.receivedAt.toISOString(), createdBy: receipt.createdBy.displayName,
    items, totalValue: items.reduce((sum, item) => sum.plus(item.lineValue), new StockDecimal(0)).toFixed(6),
  };
}

function canonicalReceipt(data: ReceiptInput) {
  const receivedAt = new Date(data.receivedAt);
  if (!Number.isFinite(receivedAt.getTime()) || receivedAt.getUTCFullYear() < 1 || receivedAt.getUTCFullYear() > 9999) {
    throw new CatalogError(400, "วันเวลารับสินค้าไม่ถูกต้อง", { receivedAt: "ระบุวันและเวลาที่ถูกต้อง" });
  }
  const items = data.items.map(item => ({
    productId: item.productId, baseUnit: item.baseUnit,
    quantity: new StockDecimal(item.quantity).toFixed(),
    unitCost: new StockDecimal(item.unitCost).toFixed(),
    allocatedCost: new StockDecimal(item.allocatedCost).toFixed(),
  }));
  return { receivedAt: receivedAt.toISOString(), source: data.source, reference: data.reference, items };
}

function existingReceipt(receipt: ReceiptRow, requestHash: string) {
  if (receipt.requestHash !== requestHash) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับข้อมูลรับสินค้าอื่นแล้ว กรุณาตรวจสอบประวัติการรับสินค้า");
  return receiptDto(receipt);
}

// Called inside the owning transaction, including Farm transfers.
export async function writeReceipt(tx: Prisma.TransactionClient, normalized: Omit<ReturnType<typeof canonicalReceipt>, "source"> & { source: "PURCHASE" | "SELF_PRODUCED" | "FARM_TRANSFER" }, requestId: string, requestHash: string, actorId: string) {
  const receivedAt = new Date(normalized.receivedAt);
  // The unique request ID claims this operation before any balances change.
  const receipt = await tx.receipt.create({ data: {
    receiptNo: `RC-${bangkokDate(receivedAt).replaceAll("-", "")}-${requestId.replaceAll("-", "")}`,
    receivedAt, source: normalized.source, reference: normalized.reference, requestId, requestHash, createdById: actorId,
  } });
  const locked = await lockStockBalances(tx, normalized.items.map(item => item.productId));
  const lines = normalized.items.map((item, lineNo) => {
    const stock = locked.get(item.productId)!;
    if (stock.product.baseUnit !== item.baseUnit) throw new CatalogError(409, "หน่วยฐานสินค้าเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่", { items: "ตรวจสอบหน่วยฐานของ SKU" });
    if (normalized.source === "FARM_TRANSFER" && !stock.product.active) throw new CatalogError(409, "สินค้าไม่ได้เปิดขายแล้ว");
    const value = receiptLineValue(item.quantity, item.unitCost, item.allocatedCost);
    stock.quantity = stock.quantity.plus(item.quantity);
    stock.inventoryValue = stock.inventoryValue.plus(value);
    return { item, lineNo, stock, value };
  });
  const totals = new Map([...locked].map(([productId, stock]) => [productId, stockTotals(stock.quantity, stock.inventoryValue)]));
  for (const { item, lineNo, stock, value } of lines) {
    await tx.receiptItem.create({ data: {
      receiptId: receipt.id, productId: item.productId, lineNo, productNameSnapshot: stock.product.name,
      skuSnapshot: stock.product.sku, unitSnapshot: stock.product.baseUnit, quantity: item.quantity, unitCost: item.unitCost, allocatedCost: item.allocatedCost,
    } });
    await tx.stockMovement.create({ data: {
      productId: item.productId, type: "RECEIPT", quantityDelta: item.quantity, valueDelta: value.toFixed(6),
      sourceType: "RECEIPT", sourceId: receipt.id, sourceLine: lineNo, requestId, createdById: actorId,
    } });
  }
  for (const [productId, data] of totals) {
    await tx.stockBalance.update({ where: { productId }, data });
  }
  return receiptDto(await tx.receipt.findUniqueOrThrow({ where: { id: receipt.id }, include: receiptInclude }));
}

export function posInventory(db: PrismaClient, now: () => Date = () => new Date()) {
  return {
    async balances() {
      const products = await db.product.findMany({ include: { balance: true }, orderBy: [{ active: "desc" }, { name: "asc" }, { sku: "asc" }] });
      return products.map(product => ({
        id: product.id, sku: product.sku, name: product.name, baseUnit: product.baseUnit, active: product.active,
        minStock: product.minStock.toString(), quantity: product.balance?.quantity.toFixed() ?? null,
        avgUnitCost: product.balance?.avgUnitCost.toFixed() ?? null, inventoryValue: product.balance?.inventoryValue.toFixed() ?? null,
        lowStock: Boolean(product.active && product.balance && product.balance.quantity.lte(product.minStock)),
      }));
    },
    async receive(input: unknown, userId: string) {
      const data = parseCatalogInput(receiptSchema, input);
      const actorId = parseCatalogInput(catalogIdSchema, userId);
      const normalized = canonicalReceipt(data);
      const requestHash = createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
      const previous = await db.receipt.findUnique({ where: { requestId: data.requestId }, include: receiptInclude });
      if (previous) return existingReceipt(previous, requestHash);
      const receivedAt = new Date(normalized.receivedAt);
      if (receivedAt.getTime() > now().getTime()) throw new CatalogError(400, "วันเวลารับสินค้าต้องไม่อยู่ในอนาคต", { receivedAt: "เลือกวันและเวลาที่รับจริง" });
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            return writeReceipt(tx, normalized, data.requestId, requestHash, actorId);
          }, { maxWait: 10_000, timeout: 30_000 });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const original = await db.receipt.findUnique({ where: { requestId: data.requestId }, include: receiptInclude });
            if (original) return existingReceipt(original, requestHash);
          }
          throw error;
        }
      }, "รายการรับสินค้าซ้ำ");
    },
    async receipt(id: string) {
      const receiptId = parseCatalogInput(catalogIdSchema, id);
      const receipt = await db.receipt.findUnique({ where: { id: receiptId }, include: receiptInclude });
      if (!receipt) throw new CatalogError(404, "ไม่พบใบรับสินค้า");
      return receiptDto(receipt);
    },
    async receipts(pageInput: unknown = 1) {
      const page = parseCatalogInput(pageSchema, pageInput);
      const [total, receipts] = await Promise.all([
        db.receipt.count(), db.receipt.findMany({ include: receiptInclude, orderBy: [{ receivedAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      ]);
      return { total, page, pageSize: PAGE_SIZE, items: receipts.map(receiptDto) };
    },
    async movements(pageInput: unknown = 1) {
      const page = parseCatalogInput(pageSchema, pageInput);
      const [total, movements] = await Promise.all([
        db.stockMovement.count(), db.stockMovement.findMany({ include: { product: { select: { sku: true, name: true, baseUnit: true } }, createdBy: { select: { displayName: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      ]);
      return { total, page, pageSize: PAGE_SIZE, items: movements.map(movement => ({
        id: movement.id, type: movement.type, productId: movement.productId, sku: movement.product.sku, name: movement.product.name, baseUnit: movement.product.baseUnit,
        quantityDelta: movement.quantityDelta.toString(), valueDelta: movement.valueDelta.toString(), sourceType: movement.sourceType, sourceId: movement.sourceId, reason: movement.reason,
        createdAt: movement.createdAt.toISOString(), createdBy: movement.createdBy.displayName,
      })) };
    },
  };
}
