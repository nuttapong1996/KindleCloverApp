import { createHash } from "node:crypto";
import { catalogIdSchema, channelSchema, checkoutSchema, salesFilterSchema, voidSchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { addCalendarDays, bangkokDate } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";
import { lockStockBalances, stockTotals, StockDecimal as Decimal } from "./stock.ts";

const include = { items: { orderBy: { id: "asc" as const } }, payment: true, void: { include: { createdBy: { select: { displayName: true } } } }, channel: true, createdBy: { select: { displayName: true } } };
type Sale = Prisma.SaleGetPayload<{ include: typeof include }>;
const sum = (values: Prisma.Decimal[]) => values.reduce((total, value) => total.plus(value), new Decimal(0));
const money = (value: Prisma.Decimal) => {
  const rounded = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (rounded.lt(0) || rounded.gt("9999999999.99")) throw new CatalogError(400, "ยอดเงินบาทเกินขอบเขตที่รองรับ");
  return rounded;
};
function dto(sale: Sale) {
  return { id: sale.id, billNo: sale.billNo, soldAt: sale.soldAt.toISOString(), status: sale.status, channel: sale.channel.name, createdBy: sale.createdBy.displayName,
    subtotal: sale.subtotal.toFixed(2), discount: sale.discount.toFixed(2), total: sale.total.toFixed(2), fee: sale.fee.toFixed(2), cogs: sale.cogs.toFixed(6),
    items: sale.items.map(item => ({ id: item.id, name: item.productNameSnapshot, sku: item.skuSnapshot, baseUnit: item.unitSnapshot, quantity: item.quantity.toFixed(), unitPrice: item.unitPrice.toFixed(), lineDiscount: item.lineDiscount.toFixed(2), lineTotal: item.lineTotal.toFixed(2) })),
    void: sale.void ? { reason: sale.void.reason, voidedAt: sale.void.voidedAt.toISOString(), createdBy: sale.void.createdBy.displayName, refundAmount: sale.payment?.amount.toFixed(2) ?? sale.total.toFixed(2) } : null,
    payment: sale.payment ? { method: sale.payment.method, amount: sale.payment.amount.toFixed(2), tenderedAmount: sale.payment.tenderedAmount?.toFixed(2) ?? null, changeAmount: sale.payment.changeAmount?.toFixed(2) ?? null, reference: sale.payment.reference } : null };
}
function replay(row: Sale, hash: string) {
  if (row.requestHash !== hash) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับบิลอื่นแล้ว");
  return dto(row);
}
function channelDto(row: { id: string; name: string; active: boolean; feeType: string | null; feeRate: Prisma.Decimal | null }) {
  return { ...row, feeRate: row.feeRate?.toFixed() ?? null };
}
export function posSales(db: PrismaClient, now = () => new Date()) {
  return {
    channels: {
      async list() { return (await db.salesChannel.findMany({ orderBy: { name: "asc" } })).map(channelDto); },
      async create(input: unknown) { const data = parseCatalogInput(channelSchema, input); return catalogWrite(async () => channelDto(await db.salesChannel.create({ data })), "ชื่อช่องทางซ้ำ"); },
      async update(id: string, input: unknown) { const data = parseCatalogInput(channelSchema, input); return catalogWrite(async () => channelDto(await db.salesChannel.update({ where: { id: parseCatalogInput(catalogIdSchema, id) }, data })), "ชื่อช่องทางซ้ำ"); },
    },
    async bill(id: string) {
      const row = await db.sale.findUnique({ where: { id: parseCatalogInput(catalogIdSchema, id) }, include });
      if (!row) throw new CatalogError(404, "ไม่พบบิล");
      return dto(row);
    },
    async history(input: unknown = {}) {
      const filters = parseCatalogInput(salesFilterSchema, input);
      const where: Prisma.SaleWhereInput = {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.from || filters.to ? { soldAt: {
          ...(filters.from ? { gte: new Date(`${filters.from}T00:00:00+07:00`) } : {}),
          ...(filters.to ? { lte: new Date(`${filters.to}T23:59:59.999+07:00`) } : {}),
        } } : {}),
        ...(filters.query ? { OR: [
          { billNo: { contains: filters.query, mode: "insensitive" } },
          { items: { some: { OR: [{ skuSnapshot: { contains: filters.query, mode: "insensitive" } }, { productNameSnapshot: { contains: filters.query, mode: "insensitive" } }] } } },
        ] } : {}),
      };
      // Use the exclusive start of the next Bangkok day to include sub-millisecond DB timestamps.
      if (filters.to && filters.to !== "9999-12-31") {
        where.soldAt = { ...(filters.from ? { gte: new Date(`${filters.from}T00:00:00+07:00`) } : {}), lt: new Date(`${addCalendarDays(filters.to, 1)}T00:00:00+07:00`) };
      }
      const pageSize = 30;
      const [total, rows] = await Promise.all([
        db.sale.count({ where }), db.sale.findMany({ where, include, orderBy: [{ soldAt: "desc" }, { id: "desc" }], skip: (filters.page - 1) * pageSize, take: pageSize }),
      ]);
      return { page: filters.page, pageSize, total, items: rows.map(dto) };
    },
    async voidBill(id: string, input: unknown, actor: string) {
      const saleId = parseCatalogInput(catalogIdSchema, id);
      const data = parseCatalogInput(voidSchema, input);
      const createdById = parseCatalogInput(catalogIdSchema, actor);
      const reuse = async (record: { saleId: string; reason: string }) => {
        if (record.saleId !== saleId || record.reason !== data.reason) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับการยกเลิกอื่นแล้ว");
        return dto(await db.sale.findUniqueOrThrow({ where: { id: saleId }, include }));
      };
      const prior = await db.saleVoid.findUnique({ where: { requestId: data.requestId } });
      if (prior) return reuse(prior);
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            await tx.$queryRaw`SELECT id FROM pos.sales WHERE id = ${saleId}::uuid FOR UPDATE`;
            const original = await tx.sale.findUnique({ where: { id: saleId }, include });
            if (!original) throw new CatalogError(404, "ไม่พบบิล");
            const previous = await tx.saleVoid.findUnique({ where: { requestId: data.requestId } });
            if (previous) {
              if (previous.saleId !== saleId || previous.reason !== data.reason) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับการยกเลิกอื่นแล้ว");
              return dto(original);
            }
            if (original.status !== "PAID" || original.void) throw new CatalogError(409, "บิลนี้ถูกยกเลิกแล้ว");
            if (!original.payment || !original.payment.amount.eq(original.total) || original.items.length === 0
              || !sum(original.items.map(item => item.cogs)).eq(original.cogs)) throw new CatalogError(409, "ข้อมูลบิลไม่สมบูรณ์ กรุณาตรวจสอบก่อนคืนเงิน");
            const stocks = await lockStockBalances(tx, original.items.map(item => item.productId));
            const record = await tx.saleVoid.create({ data: { saleId, reason: data.reason, requestId: data.requestId, createdById, voidedAt: now() } });
            for (const [sourceLine, item] of original.items.entries()) {
              const stock = stocks.get(item.productId)!;
              if (stock.product.baseUnit !== item.unitSnapshot) throw new CatalogError(409, "หน่วยฐานสินค้าไม่ตรงกับประวัติบิล");
              stock.quantity = stock.quantity.plus(item.quantity);
              stock.inventoryValue = stock.inventoryValue.plus(item.cogs);
              await tx.stockMovement.create({ data: { productId: item.productId, type: "VOID", quantityDelta: item.quantity, valueDelta: item.cogs, sourceType: "VOID", sourceId: record.id, sourceLine, requestId: data.requestId, createdById } });
            }
            for (const stock of stocks.values()) await tx.stockBalance.update({ where: { id: stock.balance.id }, data: stockTotals(stock.quantity, stock.inventoryValue) });
            await tx.sale.update({ where: { id: saleId }, data: { status: "VOIDED" } });
            return dto(await tx.sale.findUniqueOrThrow({ where: { id: saleId }, include }));
          }, { maxWait: 10_000, timeout: 30_000 });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const existing = await db.saleVoid.findUnique({ where: { requestId: data.requestId } });
            if (existing) return reuse(existing);
          }
          throw error;
        }
      }, "บิลถูกยกเลิกแล้ว");
    },
    async checkout(input: unknown, actor: string) {
      const { requestId, ...data } = parseCatalogInput(checkoutSchema, input);
      const createdById = parseCatalogInput(catalogIdSchema, actor);
      data.items.sort((a, b) => a.productId.localeCompare(b.productId));
      const hash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
      const prior = await db.sale.findUnique({ where: { requestId }, include });
      if (prior) return replay(prior, hash);
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            const stocks = await lockStockBalances(tx, data.items.map(item => item.productId));
            const existing = await tx.sale.findUnique({ where: { requestId }, include });
            if (existing) return replay(existing, hash);
            const channel = await tx.salesChannel.findUnique({ where: { id: data.channelId } });
            if (!channel?.active) throw new CatalogError(409, "ช่องทางขายไม่พร้อมใช้งาน");
            const activeCategories = await tx.category.findMany({ where: { id: { in: [...stocks.values()].map(stock => stock.product.categoryId) }, active: true }, select: { id: true } });
            const activeCategoryIds = new Set(activeCategories.map(category => category.id));
            const lines = data.items.map(item => {
              const stock = stocks.get(item.productId)!;
              const product = stock.product;
              const quantity = new Decimal(item.quantity);
              if (!product.active || !activeCategoryIds.has(product.categoryId) || product.baseUnit !== item.baseUnit || !product.priceThb.eq(item.expectedPrice)) throw new CatalogError(409, "สินค้า ราคา หรือหน่วยขายเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่");
              if (stock.quantity.lt(quantity)) throw new CatalogError(409, `สินค้า ${product.sku} คงเหลือไม่เพียงพอ`);
              const gross = money(quantity.times(product.priceThb));
              const cogs = stock.quantity.eq(quantity) ? stock.inventoryValue : stock.inventoryValue.times(quantity).div(stock.quantity).toDecimalPlaces(6);
              return { item, stock, product, quantity, gross, cogs };
            });
            const subtotal = money(sum(lines.map(line => line.gross)));
            const discount = new Decimal(data.discount);
            if (discount.gt(subtotal)) throw new CatalogError(400, "ส่วนลดเกินยอดสินค้า");
            const total = subtotal.minus(discount);
            const fee = money(data.feeOverride !== null ? new Decimal(data.feeOverride) : channel.feeType === "PERCENT" ? total.times(channel.feeRate!).div(100) : new Decimal(channel.feeRate ?? 0));
            const tendered = data.tenderedAmount === null ? null : new Decimal(data.tenderedAmount);
            if (tendered && tendered.lt(total)) throw new CatalogError(400, "เงินสดรับไม่เพียงพอ");
            const cogs = sum(lines.map(line => line.cogs));
            if (cogs.gt("999999999999999999.999999")) throw new CatalogError(400, "ต้นทุนรวมเกินขอบเขต");
            const soldAt = now();
            const sale = await tx.sale.create({ data: { requestId, requestHash: hash, createdById, channelId: channel.id,
              billNo: `SL-${bangkokDate(soldAt).replaceAll("-", "")}-${requestId.replaceAll("-", "")}`, soldAt,
              subtotal, discount, total, fee, cogs } });
            // Allocate cents by cumulative proportional totals. The final cumulative allocation equals the bill discount.
            let cumulative = new Decimal(0);
            let allocated = new Decimal(0);
            for (const [sourceLine, line] of lines.entries()) {
              cumulative = cumulative.plus(line.gross);
              const target = subtotal.isZero() ? new Decimal(0) : discount.times(cumulative).div(subtotal).toDecimalPlaces(2);
              const lineDiscount = target.minus(allocated);
              allocated = target;
              await tx.saleItem.create({ data: { saleId: sale.id, productId: line.product.id, productNameSnapshot: line.product.name, skuSnapshot: line.product.sku, unitSnapshot: line.product.baseUnit, quantity: line.quantity, unitPrice: line.product.priceThb, lineDiscount, lineTotal: line.gross.minus(lineDiscount), cogs: line.cogs } });
              const remaining = line.stock.quantity.minus(line.quantity);
              await tx.stockBalance.update({ where: { id: line.stock.balance.id }, data: stockTotals(remaining, line.stock.inventoryValue.minus(line.cogs)) });
              await tx.stockMovement.create({ data: { productId: line.product.id, type: "SALE", quantityDelta: line.quantity.negated(), valueDelta: line.cogs.negated(), sourceType: "SALE", sourceId: sale.id, sourceLine, requestId, createdById } });
              if (remaining.lte(line.product.minStock)) await tx.notificationOutbox.create({ data: { kind: "LOW_STOCK", deduplicationKey: `LOW_STOCK:${sale.id}:${line.product.id}`, payload: { productId: line.product.id, sku: line.product.sku, quantity: remaining.toFixed(), minStock: line.product.minStock.toFixed() } } });
            }
            await tx.payment.create({ data: { saleId: sale.id, method: data.method, amount: total, tenderedAmount: tendered, changeAmount: tendered?.minus(total) ?? null, reference: data.reference } });
            return dto(await tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include }));
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const original = await db.sale.findUnique({ where: { requestId }, include });
            if (original) return replay(original, hash);
          }
          throw error;
        }
      }, "บิลถูกบันทึกแล้ว");
    },
  };
}
