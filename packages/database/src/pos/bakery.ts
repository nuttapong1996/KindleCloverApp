import { createHash } from "node:crypto";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { catalogIdSchema, pageSchema, productionSchema, recipeSchema, recipeStatusSchema } from "@kindle-clover/validation";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";
import { lockStockBalances, StockDecimal, stockTotals } from "./stock.ts";

const recipeInclude = { outputProduct: true, ingredients: { include: { product: { include: { balance: true } } }, orderBy: { productId: "asc" } } } as const;
const batchInclude = { createdBy: { select: { displayName: true } }, inputs: { orderBy: { productId: "asc" } } } as const;
type Recipe = Prisma.RecipeGetPayload<{ include: typeof recipeInclude }>;
type Batch = Prisma.ProductionBatchGetPayload<{ include: typeof batchInclude }>;

const maxQuantity = new StockDecimal("999999999.999");
const maxValue = new StockDecimal("999999999999999999.999999");
const normalized = (value: string) => new StockDecimal(value).toFixed();
const hash = (value: object) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const sum = (values: Prisma.Decimal[]) => values.reduce((total, value) => total.plus(value), new StockDecimal(0));

function recipeDto(row: Recipe) {
  const ingredients = row.ingredients.map(item => {
    const balance = item.product.balance;
    const available = balance && balance.quantity.gte(item.quantity);
    const currentCost = available ? (balance.quantity.eq(item.quantity) ? balance.inventoryValue :
      new StockDecimal(balance.inventoryValue).times(item.quantity).div(balance.quantity).toDecimalPlaces(6)) : null;
    return { productId: item.productId, sku: item.product.sku, name: item.product.name, baseUnit: item.baseUnit,
      quantity: item.quantity.toFixed(), available: balance?.quantity.toFixed() ?? "0", currentCost: currentCost?.toFixed(6) ?? null,
      ready: Boolean(available && item.product.baseUnit === item.baseUnit) };
  });
  const ready = row.outputProduct.active && row.outputProduct.baseUnit === row.outputUnit && ingredients.every(item => item.ready);
  const estimatedCost = ready ? sum(ingredients.map(item => new StockDecimal(item.currentCost!))) : null;
  return { id: row.id, name: row.name, kind: row.kind, active: row.active, outputProductId: row.outputProductId, outputSku: row.outputProduct.sku,
    outputName: row.outputProduct.name, outputPrice: row.outputProduct.priceThb.toFixed(), outputUnit: row.outputUnit, expectedYield: row.expectedYield.toFixed(), ingredients,
    estimatedCost: estimatedCost?.toFixed(6) ?? null,
    estimatedUnitCost: estimatedCost?.div(row.expectedYield).toFixed(6) ?? null, ready };
}

function batchDto(row: Batch) {
  return {
    id: row.id, recipeId: row.recipeId, recipeName: row.recipeName, kind: row.kind, outputProductId: row.outputProductId, outputSku: row.outputSku,
    outputName: row.outputName, outputUnit: row.outputUnit, runs: row.runs, expectedYield: row.expectedYield.toFixed(),
    goodQuantity: row.goodQuantity.toFixed(), lostQuantity: row.lostQuantity.toFixed(), materialCost: row.materialCost.toFixed(6),
    suppliesCost: row.suppliesCost.toFixed(2), waterCost: row.waterCost.toFixed(2), electricityCost: row.electricityCost.toFixed(2),
    transportCost: row.transportCost.toFixed(2), packagingCost: row.packagingCost.toFixed(2), totalCost: row.totalCost.toFixed(6),
    unitCost: row.goodQuantity.isZero() ? null : new StockDecimal(row.totalCost).div(row.goodQuantity).toFixed(6),
    createdAt: row.createdAt.toISOString(), createdBy: row.createdBy.displayName,
    inputs: row.inputs.map(item => ({ productId: item.productId, sku: item.sku, name: item.name, baseUnit: item.baseUnit, quantity: item.quantity.toFixed(), cost: item.cost.toFixed(6) })),
  };
}
function requireMatchingHash(row: { requestHash: string }, requestHash: string) {
  if (row.requestHash !== requestHash) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับรายการอื่นแล้ว");
}

export function posBakery(db: PrismaClient) {
  return {
    async recipes() {
      return (await db.recipe.findMany({ include: recipeInclude, orderBy: [{ active: "desc" }, { createdAt: "desc" }] })).map(recipeDto);
    },
    async createRecipe(input: unknown) {
      const { requestId, ...data } = parseCatalogInput(recipeSchema, input);
      const ingredients = data.ingredients.map(item => ({ ...item, quantity: normalized(item.quantity) })).sort((a, b) => a.productId.localeCompare(b.productId));
      const expectedYield = normalized(data.expectedYield);
      const requestHash = hash({ ...data, expectedYield, ingredients });
      const prior = await db.recipe.findUnique({ where: { id: requestId }, include: recipeInclude });
      if (prior) { requireMatchingHash(prior, requestHash); return recipeDto(prior); }
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            const stocks = await lockStockBalances(tx, [data.outputProductId, ...ingredients.map(item => item.productId)]);
            const existing = await tx.recipe.findUnique({ where: { id: requestId }, include: recipeInclude });
            if (existing) { requireMatchingHash(existing, requestHash); return recipeDto(existing); }
            const output = stocks.get(data.outputProductId)!.product;
            if (!output.active || output.baseUnit !== data.outputUnit) throw new CatalogError(409, "สินค้าและหน่วยปลายทางไม่พร้อมใช้งาน");
            for (const item of ingredients) {
              const product = stocks.get(item.productId)!.product;
              if (product.baseUnit !== item.baseUnit) throw new CatalogError(409, `ตรวจสอบหน่วยวัตถุดิบ ${product.sku}`);
            }
            return recipeDto(await tx.recipe.create({ data: { id: requestId, name: data.name, kind: data.kind, outputProductId: data.outputProductId,
              outputUnit: data.outputUnit, expectedYield, requestHash, ingredients: { create: ingredients } }, include: recipeInclude }));
          }, { maxWait: 10_000, timeout: 30_000 });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const row = await db.recipe.findUnique({ where: { id: requestId }, include: recipeInclude });
            if (row) { requireMatchingHash(row, requestHash); return recipeDto(row); }
          }
          throw error;
        }
      }, "สูตรซ้ำ");
    },
    async setRecipeStatus(id: string, input: unknown) {
      const recipeId = parseCatalogInput(catalogIdSchema, id);
      const data = parseCatalogInput(recipeStatusSchema, input);
      return catalogWrite(async () => recipeDto(await db.recipe.update({ where: { id: recipeId }, data, include: recipeInclude })), "ไม่สามารถเปลี่ยนสถานะสูตรได้");
    },
    async batches(pageInput: unknown = 1) {
      const page = parseCatalogInput(pageSchema, pageInput);
      const [total, rows] = await Promise.all([
        db.productionBatch.count(), db.productionBatch.findMany({ include: batchInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 30, take: 30 }),
      ]);
      return { page, total, pageSize: 30, items: rows.map(batchDto) };
    },
    async batch(id: string) {
      const batchId = parseCatalogInput(catalogIdSchema, id);
      const row = await db.productionBatch.findUnique({ where: { id: batchId }, include: batchInclude });
      if (!row) throw new CatalogError(404, "ไม่พบรอบผลิต");
      return batchDto(row);
    },
    async produce(input: unknown, actor: string) {
      const { requestId, recipeId, runs, ...amounts } = parseCatalogInput(productionSchema, input);
      const createdById = parseCatalogInput(catalogIdSchema, actor);
      const good = new StockDecimal(amounts.goodQuantity);
      const lost = new StockDecimal(amounts.lostQuantity);
      const overhead = {
        suppliesCost: normalized(amounts.suppliesCost), waterCost: normalized(amounts.waterCost), electricityCost: normalized(amounts.electricityCost),
        transportCost: normalized(amounts.transportCost), packagingCost: normalized(amounts.packagingCost),
      };
      const requestHash = hash({ recipeId, runs, good: good.toFixed(), lost: lost.toFixed(), ...overhead });
      const replay = (row: Batch) => { requireMatchingHash(row, requestHash); return batchDto(row); };
      const prior = await db.productionBatch.findUnique({ where: { id: requestId }, include: batchInclude });
      if (prior) return replay(prior);
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            await tx.$queryRaw`SELECT id FROM pos.recipes WHERE id = ${recipeId}::uuid FOR UPDATE`;
            const original = await tx.productionBatch.findUnique({ where: { id: requestId }, include: batchInclude });
            if (original) return replay(original);
            const recipe = await tx.recipe.findUnique({ where: { id: recipeId }, include: recipeInclude });
            if (!recipe?.active) throw new CatalogError(409, "สูตรไม่พร้อมใช้งาน");
            const expectedYield = new StockDecimal(recipe.expectedYield).times(runs);
            if (expectedYield.gt(maxQuantity)) throw new CatalogError(400, "ผลผลิตตามสูตรเกินขอบเขตที่รองรับ");
            if (recipe.kind === "PACKAGING" && !good.plus(lost).eq(expectedYield)) throw new CatalogError(400, "จำนวนดีและเสียรวมกันต้องตรงกับจำนวนบรรจุตามสูตร");
            const stocks = await lockStockBalances(tx, [recipe.outputProductId, ...recipe.ingredients.map(item => item.productId)]);
            const output = stocks.get(recipe.outputProductId)!;
            if (!output.product.active || output.product.baseUnit !== recipe.outputUnit) throw new CatalogError(409, "สินค้าปลายทางหรือหน่วยเปลี่ยนแปลง");
            const inputs = recipe.ingredients.map(item => {
              const stock = stocks.get(item.productId)!;
              if (stock.product.baseUnit !== item.baseUnit) throw new CatalogError(409, `หน่วยวัตถุดิบ ${stock.product.sku} เปลี่ยนแปลง`);
              const quantity = new StockDecimal(item.quantity).times(runs);
              if (quantity.gt(stock.quantity)) throw new CatalogError(409, `วัตถุดิบ ${stock.product.sku} คงเหลือไม่เพียงพอ`);
              const cost = quantity.eq(stock.quantity) ? stock.inventoryValue : stock.inventoryValue.times(quantity).div(stock.quantity).toDecimalPlaces(6);
              const totals = stockTotals(stock.quantity.minus(quantity), stock.inventoryValue.minus(cost));
              return { stock, quantity, cost, totals };
            });
            const materialCost = sum(inputs.map(item => item.cost));
            const totalCost = materialCost.plus(sum(Object.values(overhead).map(value => new StockDecimal(value))));
            if (totalCost.gt(maxValue)) throw new CatalogError(400, "ต้นทุนรวมเกินขอบเขตที่รองรับ");
            const outputTotals = good.isZero() ? null : stockTotals(output.quantity.plus(good), output.inventoryValue.plus(totalCost));
            const batch = await tx.productionBatch.create({ data: {
              id: requestId, recipeId, recipeName: recipe.name, kind: recipe.kind, outputProductId: output.product.id, outputSku: output.product.sku,
              outputName: output.product.name, outputUnit: output.product.baseUnit, runs, expectedYield, goodQuantity: good, lostQuantity: lost,
              materialCost, ...overhead, totalCost, requestHash, createdById,
            } });
            for (const [sourceLine, item] of inputs.entries()) {
              const { stock, quantity, cost, totals } = item;
              const product = stock.product;
              await tx.productionInput.create({ data: { batchId: batch.id, productId: product.id, sku: product.sku, name: product.name, baseUnit: product.baseUnit, quantity, cost } });
              await tx.stockBalance.update({ where: { productId: product.id }, data: totals });
              await tx.stockMovement.create({ data: { productId: product.id, type: "PRODUCTION_CONSUME", quantityDelta: quantity.negated(), valueDelta: cost.negated(),
                sourceType: "PRODUCTION", sourceId: batch.id, sourceLine, requestId, createdById } });
              if (product.active && new StockDecimal(totals.quantity).lte(product.minStock)) {
                await tx.notificationOutbox.create({ data: { kind: "LOW_STOCK", deduplicationKey: `LOW_STOCK:PRODUCTION:${batch.id}:${product.id}`,
                  payload: { productId: product.id, sku: product.sku, quantity: totals.quantity, minStock: product.minStock.toFixed() } } });
              }
            }
            if (outputTotals) {
              await tx.stockBalance.update({ where: { productId: output.product.id }, data: outputTotals });
              await tx.stockMovement.create({ data: { productId: output.product.id, type: "PRODUCTION_OUTPUT", quantityDelta: good, valueDelta: totalCost,
                sourceType: "PRODUCTION", sourceId: batch.id, sourceLine: inputs.length, requestId, createdById } });
            }
            return batchDto(await tx.productionBatch.findUniqueOrThrow({ where: { id: batch.id }, include: batchInclude }));
          }, { maxWait: 10_000, timeout: 30_000 });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const original = await db.productionBatch.findUnique({ where: { id: requestId }, include: batchInclude });
            if (original) return replay(original);
          }
          throw error;
        }
      }, "รอบผลิตซ้ำ");
    },
  };
}
