import { cashEntrySchema, catalogIdSchema, reportRangeSchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { bangkokDate, dateOnly, dateString } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";
import { StockDecimal } from "./stock.ts";

const include = { createdBy: { select: { displayName: true } } } as const;
type Entry = Prisma.IncomeExpenseGetPayload<{ include: typeof include }>;
function dto(row: Entry) {
  return { id: row.id, direction: row.direction, category: row.category, amount: row.amount.toFixed(2),
    onDate: dateString(row.onDate), note: row.note, sourceType: row.sourceType, createdBy: row.createdBy.displayName };
}

export function posFinances(db: PrismaClient, now = () => new Date()) {
  return {
    async list() {
      return (await db.incomeExpense.findMany({ include, orderBy: [{ onDate: "desc" }, { createdAt: "desc" }] })).map(dto);
    },
    async create(input: unknown, actor: string) {
      const { requestId, ...data } = parseCatalogInput(cashEntrySchema, input);
      const createdById = parseCatalogInput(catalogIdSchema, actor);
      const amount = new StockDecimal(data.amount).toFixed(2);
      const replay = (row: Entry) => {
        const result = dto(row);
        if (row.sourceType !== null || result.amount !== amount || result.direction !== data.direction ||
          result.category !== data.category || result.onDate !== data.onDate || result.note !== data.note) {
          throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับรายการอื่นแล้ว");
        }
        return result;
      };
      const previous = await db.incomeExpense.findUnique({ where: { requestId }, include });
      if (previous) return replay(previous);
      if (data.onDate > bangkokDate(now())) throw new CatalogError(400, "วันที่ต้องไม่อยู่ในอนาคต");
      return catalogWrite(async () => {
        try {
          return dto(await db.incomeExpense.create({ data: { ...data, amount, onDate: dateOnly(data.onDate), requestId, createdById }, include }));
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const original = await db.incomeExpense.findUnique({ where: { requestId }, include });
            if (original) return replay(original);
          }
          throw error;
        }
      }, "รายการรายรับรายจ่ายซ้ำ");
    },
    async report(input: unknown) {
      const { from, to } = parseCatalogInput(reportRangeSchema, input);
      const start = new Date(`${from}T00:00:00+07:00`);
      const end = new Date(new Date(`${to}T00:00:00+07:00`).getTime() + 86_400_000);
      const interval = { gte: start, lt: end };
      // Sales are recognized on sale date. Refunds reverse the original amounts on the void date.
      const [sales, entries, adjustments, failedProduction] = await db.$transaction([
        db.sale.findMany({ where: { OR: [{ soldAt: interval }, { void: { voidedAt: interval } }] },
          include: { channel: true, void: true, items: { include: { product: { include: { category: true } } } } } }),
        db.incomeExpense.findMany({ where: { onDate: { gte: dateOnly(from), lte: dateOnly(to) }, sourceType: null } }),
        db.stockMovement.findMany({ where: { createdAt: interval, type: { in: ["ADJUSTMENT", "WASTE"] } } }),
        db.productionBatch.aggregate({ where: { createdAt: interval, goodQuantity: 0 }, _sum: { totalCost: true } }),
      ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      let netSales = new StockDecimal(0), cogs = new StockDecimal(0), fees = new StockDecimal(0);
      let income = new StockDecimal(0), expense = new StockDecimal(0), stockLoss = new StockDecimal(0);
      const categories = new Map<string, { sales: Prisma.Decimal; cogs: Prisma.Decimal }>();
      const channels = new Map<string, { sales: Prisma.Decimal; fees: Prisma.Decimal }>();
      const cashCategories = new Map<string, { income: Prisma.Decimal; expense: Prisma.Decimal }>();
      for (const sale of sales) {
        const factor = Number(sale.soldAt >= start && sale.soldAt < end) -
          Number(Boolean(sale.void && sale.void.voidedAt >= start && sale.void.voidedAt < end));
        netSales = netSales.plus(new StockDecimal(sale.total).times(factor));
        cogs = cogs.plus(new StockDecimal(sale.cogs).times(factor));
        fees = fees.plus(new StockDecimal(sale.fee).times(factor));
        const channel = channels.get(sale.channel.name) ?? { sales: new StockDecimal(0), fees: new StockDecimal(0) };
        channels.set(sale.channel.name, { sales: channel.sales.plus(new StockDecimal(sale.total).times(factor)), fees: channel.fees.plus(new StockDecimal(sale.fee).times(factor)) });
        for (const item of sale.items) {
          const name = item.product.category.name;
          const category = categories.get(name) ?? { sales: new StockDecimal(0), cogs: new StockDecimal(0) };
          categories.set(name, { sales: category.sales.plus(new StockDecimal(item.lineTotal).times(factor)), cogs: category.cogs.plus(new StockDecimal(item.cogs).times(factor)) });
        }
      }
      for (const entry of entries) {
        const category = cashCategories.get(entry.category) ?? { income: new StockDecimal(0), expense: new StockDecimal(0) };
        if (entry.direction === "INCOME") {
          income = income.plus(entry.amount);
          category.income = category.income.plus(entry.amount);
        } else {
          expense = expense.plus(entry.amount);
          category.expense = category.expense.plus(entry.amount);
        }
        cashCategories.set(entry.category, category);
      }
      for (const movement of adjustments) stockLoss = stockLoss.minus(movement.valueDelta);
      stockLoss = stockLoss.plus(failedProduction._sum.totalCost ?? 0);
      const grossProfit = netSales.minus(cogs);
      return { from, to, netSales: netSales.toFixed(2), cogs: cogs.toFixed(6), fees: fees.toFixed(2),
        income: income.toFixed(2), expense: expense.toFixed(2), stockLoss: stockLoss.toFixed(6),
        grossProfit: grossProfit.toFixed(2), profit: grossProfit.minus(fees).minus(expense).plus(income).minus(stockLoss).toFixed(2),
        categories: [...categories].map(([name, value]) => ({ name, sales: value.sales.toFixed(2), cogs: value.cogs.toFixed(6) })),
        cashCategories: [...cashCategories].map(([name, value]) => ({ name, income: value.income.toFixed(2), expense: value.expense.toFixed(2) })),
        channels: [...channels].map(([name, value]) => ({ name, sales: value.sales.toFixed(2), fees: value.fees.toFixed(2) })),
      };
    },
  };
}
