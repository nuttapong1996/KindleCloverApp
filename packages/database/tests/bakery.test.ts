import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { bangkokDate } from "@kindle-clover/shared/dates";
import { posCatalog } from "../src/catalog/pos.ts";
import { posBakery } from "../src/pos/bakery.ts";
import { posInventory } from "../src/pos/inventory.ts";
import { posFinances } from "../src/pos/finances.ts";
import { posSales } from "../src/pos/sales.ts";
import { createDatabaseClient } from "../src/index.ts";
import type { PrismaClient } from "../src/generated/client.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

const fails = (operation: () => Promise<unknown>, status: number) => assert.rejects(operation, error => error instanceof CatalogError && error.status === status);

async function fixture(db: PrismaClient) {
  const key = randomUUID();
  const user = await db.user.create({ data: { email: key + "@example.test", displayName: "Baker" } });
  const catalog = posCatalog(db);
  const category = await catalog.categories.create({ name: key });
  const product = (suffix: string, baseUnit: "KG" | "PIECE" | "BOX", priceThb = "0") => catalog.products.create({
    sku: key + suffix, name: suffix, categoryId: category.id, baseUnit, priceThb, minStock: "0",
  });
  const flour = await product("-flour", "KG");
  const sugar = await product("-sugar", "KG");
  await db.product.update({ where: { id: sugar.id }, data: { active: false } });
  const cookies = await product("-cookie", "PIECE", "10");
  const packaging = await product("-packaging", "PIECE");
  const boxes = await product("-box", "BOX", "50");
  await posInventory(db).receive({ requestId: randomUUID(), source: "PURCHASE", receivedAt: new Date().toISOString(), items: [
    { productId: flour.id, baseUnit: "KG", quantity: "2", unitCost: "40" },
    { productId: sugar.id, baseUnit: "KG", quantity: "1", unitCost: "30" },
    { productId: packaging.id, baseUnit: "PIECE", quantity: "2", unitCost: "2" },
  ] }, user.id);
  const recipeInput = { requestId: randomUUID(), name: "Cookies", outputProductId: cookies.id, outputUnit: "PIECE", expectedYield: "10",
    ingredients: [{ productId: flour.id, baseUnit: "KG", quantity: "0.5" }, { productId: sugar.id, baseUnit: "KG", quantity: "0.2" }] };
  const bakery = posBakery(db);
  const recipe = await bakery.createRecipe(recipeInput);
  const production = { requestId: randomUUID(), recipeId: recipe.id, runs: 1, goodQuantity: "8", lostQuantity: "2", electricityCost: "4" };
  return { user, flour, sugar, cookies, packaging, boxes, bakery, recipeInput, recipe, production };
}

test("Bakery production allocates exact cost, packages without double stock, recognizes total loss and replays requests", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const { user, flour, sugar, cookies, packaging, boxes, bakery, recipeInput, recipe, production } = await fixture(db);
    assert.equal(recipe.estimatedCost, "26.000000");
    assert.equal(recipe.estimatedUnitCost, "2.600000");
    assert.equal((await bakery.createRecipe({ ...recipeInput, ingredients: [...recipeInput.ingredients].reverse() })).id, recipe.id);
    await fails(() => bakery.createRecipe({ ...recipeInput, name: "Different" }), 409);
    await fails(() => bakery.createRecipe({ ...recipeInput, requestId: randomUUID(), ingredients: [{ productId: cookies.id, baseUnit: "PIECE", quantity: "1" }] }), 400);
    await fails(() => bakery.produce({ ...production, requestId: randomUUID(), runs: 10 }, user.id), 409);
    assert.equal(await db.productionBatch.count(), 0);
    const batch = await bakery.produce(production, user.id);
    assert.equal(batch.materialCost, "26.000000");
    assert.equal(batch.totalCost, "30.000000");
    assert.equal(batch.unitCost, "3.750000");
    assert.deepEqual(await bakery.produce({ ...production, goodQuantity: "8.000", electricityCost: "4.00" }, user.id), batch);
    await fails(() => bakery.produce({ ...production, goodQuantity: "9" }, user.id), 409);
    const balance = async (productId: string) => {
      const row = await db.stockBalance.findUniqueOrThrow({ where: { productId } });
      return [row.quantity.toFixed(), row.inventoryValue.toFixed()];
    };
    assert.deepEqual(await balance(flour.id), ["1.5", "60"]);
    assert.deepEqual(await balance(sugar.id), ["0.8", "24"]);
    assert.deepEqual(await balance(cookies.id), ["8", "30"]);
    const pack = await bakery.createRecipe({ requestId: randomUUID(), kind: "PACKAGING", name: "Six cookies", outputProductId: boxes.id, outputUnit: "BOX", expectedYield: "1", ingredients: [
      { productId: cookies.id, baseUnit: "PIECE", quantity: "6" }, { productId: packaging.id, baseUnit: "PIECE", quantity: "1" },
    ] });
    const packInput = { requestId: randomUUID(), recipeId: pack.id, runs: 1, goodQuantity: "1", lostQuantity: "0" };
    await fails(() => bakery.produce({ ...packInput, goodQuantity: "2" }, user.id), 400);
    assert.equal((await bakery.produce(packInput, user.id)).totalCost, "24.500000");
    assert.deepEqual(await balance(cookies.id), ["2", "7.5"]);
    assert.deepEqual(await balance(packaging.id), ["1", "2"]);
    assert.deepEqual(await balance(boxes.id), ["1", "24.5"]);
    const lost = await bakery.produce({ ...production, requestId: randomUUID(), goodQuantity: "0", lostQuantity: "10" }, user.id);
    assert.equal(lost.unitCost, null);
    assert.equal(lost.totalCost, "30.000000");
    assert.deepEqual(await balance(cookies.id), ["2", "7.5"]);
    assert.equal(await db.stockMovement.count({ where: { type: "PRODUCTION_OUTPUT" } }), 2);
    assert.equal(await db.stockMovement.count({ where: { type: "PRODUCTION_CONSUME" } }), 6);
    assert.equal(await db.incomeExpense.count(), 0);
    await bakery.setRecipeStatus(recipe.id, { active: false });
    await fails(() => bakery.produce({ ...production, requestId: randomUUID() }, user.id), 409);
    assert.deepEqual(await bakery.produce(production, user.id), batch);
    const sales = posSales(db);
    const channel = await sales.channels.create({ name: "Store", active: true, feeType: null });
    const bill = await sales.checkout({ requestId: randomUUID(), channelId: channel.id, discount: "0", method: "CASH", tenderedAmount: "50",
      confirmed: true, items: [{ productId: boxes.id, baseUnit: "BOX", expectedPrice: "50", quantity: "1" }] }, user.id);
    assert.equal(bill.cogs, "24.500000");
    const day = bangkokDate();
    const report = await posFinances(db).report({ from: day, to: day });
    assert.equal(report.stockLoss, "30.000000");
    assert.equal(report.profit, "-4.50");
    assert.deepEqual(await balance(boxes.id), ["0", "0"]);
  } finally { await close(); }
});

test("Production stores exact full value even when unit cost is repeating and rolls back all changes on failure", async () => {
  const { db, embedded, close } = await embeddedPrisma();
  try {
    const { user, cookies, flour, bakery, production } = await fixture(db);
    await embedded.exec("CREATE FUNCTION pos.fail_production_output() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.type::text = 'PRODUCTION_OUTPUT' THEN RAISE EXCEPTION 'fixture output failure'; END IF; RETURN NEW; END; $$; CREATE TRIGGER reject_output BEFORE INSERT ON pos.stock_movements FOR EACH ROW EXECUTE FUNCTION pos.fail_production_output()");
    const input = { ...production, goodQuantity: "7", lostQuantity: "3" };
    await assert.rejects(() => bakery.produce(input, user.id));
    assert.equal(await db.productionBatch.count(), 0);
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: flour.id } })).quantity.toFixed(), "2");
    assert.equal(await db.stockMovement.count({ where: { type: "PRODUCTION_CONSUME" } }), 0);
    await embedded.exec("DROP TRIGGER reject_output ON pos.stock_movements");
    const result = await bakery.produce(input, user.id);
    assert.equal(result.unitCost, "4.285714");
    const output = await db.stockBalance.findUniqueOrThrow({ where: { productId: cookies.id } });
    assert.equal(output.inventoryValue.toFixed(), "30");
  } finally { await close(); }
});

const testUrl = process.env.TEST_DATABASE_URL;
test("PostgreSQL production competes for ingredients and replays simultaneous requests", { skip: !testUrl }, async () => {
  if (!decodeURIComponent(new URL(testUrl!).pathname.slice(1)).endsWith("_test")) throw new Error("Use dedicated _test database");
  const db = createDatabaseClient(testUrl!);
  try {
    const { user, flour, cookies, bakery, production } = await fixture(db);
    const results = await Promise.all([bakery.produce(production, user.id), bakery.produce(production, user.id)]);
    assert.deepEqual(results[0], results[1]);
    const attempts = await Promise.allSettled([1, 2].map(() => bakery.produce({ ...production, requestId: randomUUID(), runs: 3, goodQuantity: "30", lostQuantity: "0" }, user.id)));
    assert.equal(attempts.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(attempts.filter(result => result.status === "rejected" && result.reason instanceof CatalogError && result.reason.status === 409).length, 1);
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: flour.id } })).quantity.toFixed(), "0");
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: cookies.id } })).quantity.toFixed(), "38");
  } finally { await db.$disconnect(); }
});
