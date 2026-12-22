import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError, authenticatedJson } from "@kindle-clover/shared/catalog";
import { farmCatalog } from "../src/catalog/farm.ts";
import { farmCycles } from "../src/farm/cycles.ts";
import { farmLogs } from "../src/farm/logs.ts";
import { posCatalog } from "../src/catalog/pos.ts";
import { posInventory } from "../src/pos/inventory.ts";
import { StockDecimal } from "../src/pos/stock.ts";
import { posSales } from "../src/pos/sales.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

const clock = () => new Date("2026-12-22T12:00:00Z");
const fails = (fn: () => Promise<unknown>, status: number) => assert.rejects(fn, (error: unknown) => error instanceof CatalogError && error.status === status);
test("Farm activity and preparation costs validate, replay, preserve cycle history and allow dated backfill", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const user = await db.user.create({ data: { email: "logs@example.test", displayName: "Fixture" } });
    const catalog = farmCatalog(db);
    const variety = await catalog.varieties.create({ cropName: "ผัก", varietyName: "ตัวอย่าง", harvestDays: 25 });
    const plot = await catalog.plots.create({ code: "A", method: "HYDRO" });
    const cycles = farmCycles(db, clock);
    const plan = { varietyId: variety.id, plotId: plot.id, plannedOn: "2026-12-21" };
    const cycle = await cycles.create({ ...plan, requestId: randomUUID() });
    const logs = farmLogs(db, clock);
    const cost = { cycleId: cycle.id, requestId: randomUUID(), onDate: "2026-12-20", category: "MATERIAL", amountThb: "20.00" };
    const saved = await logs.costs.create(cost, user.id);
    assert.equal(saved.amountThb, "20");
    assert.equal((await logs.costs.create({ ...cost, amountThb: "020" }, user.id)).id, saved.id);
    await fails(() => logs.costs.create({ ...cost, amountThb: "21" }, user.id), 409);
    await fails(() => logs.costs.create({ ...cost, requestId: randomUUID(), amountThb: "0" }, user.id), 400);
    const activity = { cycleId: cycle.id, requestId: randomUUID(), onDate: "2026-12-22", kind: "PH_EC", ph: "6.50", ecMsCm: "1.200", fertilizerNote: "A/B 5 ml" };
    const recorded = await logs.activities.create(activity, user.id);
    assert.equal(recorded.ph, "6.5");
    assert.equal((await logs.activities.create({ ...activity, ph: "6.5", ecMsCm: "1.2" }, user.id)).id, recorded.id);
    await fails(() => logs.activities.create({ ...activity, ph: "14.01" }, user.id), 400);
    await fails(() => logs.activities.create({ ...activity, requestId: randomUUID(), onDate: "2026-12-23" }, user.id), 400);
    const other = await catalog.plots.create({ code: "B", method: "SOIL" });
    await fails(() => cycles.update(cycle.id, { ...plan, plotId: other.id }), 409);
    await fails(() => cycles.update(cycle.id, { ...plan, sownOn: "2026-12-21", closedOn: "2026-12-21" }), 409);
    await cycles.update(cycle.id, { ...plan, sownOn: "2026-12-21", closedOn: "2026-12-22" });
    assert.equal((await logs.activities.list()).length, 1);
    assert.equal((await logs.costs.list()).length, 1);
    assert.equal((await logs.costs.create({ ...cost, requestId: randomUUID() }, user.id)).amountThb, "20");
    assert.equal(await db.activity.count(), 1);
  } finally { await close(); }
});
async function fixture() {
  const context = await embeddedPrisma();
  const { db } = context;
  const catalog = posCatalog(db);
  const category = await catalog.categories.create({ name: "Fixture" });
  const product = await catalog.products.create({ sku: "COOKIE", name: "Cookie", categoryId: category.id, baseUnit: "PIECE", priceThb: "15", minStock: "15" });
  const user = await db.user.create({ data: { email: "sale@example.test", displayName: "Fixture" } });
  const inventory = posInventory(db, clock);
  for (const cost of ["6", "8"]) await inventory.receive({ requestId: randomUUID(), receivedAt: clock().toISOString(), source: "PURCHASE", items: [{ productId: product.id, baseUnit: "PIECE", quantity: "10", unitCost: cost }] }, user.id);
  const sales = posSales(db, clock);
  const channel = await sales.channels.create({ name: "Fixture channel", feeType: "PERCENT", feeRate: "10", active: true });
  const input = { requestId: randomUUID(), channelId: channel.id, discount: "5", method: "CASH", tenderedAmount: "100", confirmed: true, items: [{ productId: product.id, baseUnit: "PIECE", expectedPrice: "15", quantity: "5" }] };
  return { ...context, catalog, category, product, user, sales, channel, input, inventory };
}
test("Checkout snapshots exact totals, payment, stock, low-stock outbox and retries", async () => {
  const { db, product, user, sales, channel, input, close } = await fixture();
  try {
    const bill = await sales.checkout(input, user.id);
    assert.deepEqual([bill.subtotal, bill.discount, bill.total, bill.cogs, bill.fee, bill.payment?.changeAmount], ["75.00", "5.00", "70.00", "35.000000", "7.00", "30.00"]);
    assert.equal((await sales.checkout({ ...input, discount: "5.00" }, user.id)).id, bill.id);
    await fails(() => sales.checkout({ ...input, discount: "6" }, user.id), 409);
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([balance.quantity.toFixed(), balance.inventoryValue.toFixed()], ["15", "105"]);
    assert.equal(await db.notificationOutbox.count(), 1);
    assert.equal(await db.stockMovement.count({ where: { type: "SALE" } }), 1);
    await sales.channels.update(channel.id, { name: channel.name, feeType: "FIXED", feeRate: "2", active: false });
    assert.equal((await sales.bill(bill.id)).fee, "7.00");
    assert.equal((await sales.checkout(input, user.id)).id, bill.id);
    await fails(() => sales.checkout({ ...input, requestId: randomUUID() }, user.id), 409);
  } finally { await close(); }
});
test("Checkout rejects stale price, excess discount, insufficient tender and stock; rolls back on outbox failure", async () => {
  const { db, embedded, product, user, sales, input, close } = await fixture();
  try {
    await fails(() => sales.checkout({ ...input, tenderedAmount: "69" }, user.id), 400);
    await fails(() => sales.checkout({ ...input, discount: "76" }, user.id), 400);
    await fails(() => sales.checkout({ ...input, items: [{ ...input.items[0], expectedPrice: "14" }] }, user.id), 409);
    await fails(() => sales.checkout({ ...input, items: [{ ...input.items[0], quantity: "21" }] }, user.id), 409);
    await embedded.exec("CREATE FUNCTION pos.fail_outbox() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END; $$; CREATE TRIGGER fail_outbox BEFORE INSERT ON pos.notification_outbox FOR EACH ROW EXECUTE FUNCTION pos.fail_outbox();");
    await assert.rejects(() => sales.checkout(input, user.id));
    assert.equal(await db.sale.count(), 0);
    assert.equal(await db.saleItem.count(), 0);
    assert.equal(await db.payment.count(), 0);
    assert.equal(await db.stockMovement.count({ where: { type: "SALE" } }), 0);
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } })).quantity.toFixed(), "20");
    await embedded.exec("DROP TRIGGER fail_outbox ON pos.notification_outbox;");
    await sales.checkout(input, user.id);
    assert.equal(await db.sale.count(), 1);
  } finally { await close(); }
});
test("Checkout allocates discount cents, accepts weighted transfer and zeroes exhausted stock value", async () => {
  const { db, catalog, category, product, user, inventory, sales, input, close } = await fixture();
  try {
    const weight = await catalog.products.create({ sku: "WEIGHT", name: "Weighted", categoryId: category.id, baseUnit: "KG", priceThb: "0.333333" });
    await inventory.receive({ requestId: randomUUID(), receivedAt: clock().toISOString(), source: "SELF_PRODUCED", items: [{ productId: weight.id, baseUnit: "KG", quantity: "0.333", unitCost: "0.333333" }] }, user.id);
    const bill = await sales.checkout({ ...input, discount: "0.01", method: "TRANSFER", tenderedAmount: null, feeOverride: "0.12", items: [{ ...input.items[0], quantity: "20" }, { productId: weight.id, baseUnit: "KG", expectedPrice: "0.333333", quantity: "0.333" }] }, user.id);
    assert.equal(bill.total, "300.10");
    assert.equal(bill.payment?.changeAmount, null);
    assert.equal(bill.fee, "0.12");
    assert.equal(bill.items.reduce((sum, line) => sum.plus(line.lineDiscount), new StockDecimal(0)).toFixed(2), "0.01");
    for (const id of [product.id, weight.id]) {
      const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: id } });
      assert.equal(balance.quantity.toFixed(), "0");
      assert.equal(balance.inventoryValue.toFixed(), "0");
    }
  } finally { await close(); }
});
test("Business API denies anonymous and cross-origin write before calling domain service", async () => {
  const request = () => new Request("https://example.test/api/sales", { method: "POST", headers: { origin: "https://elsewhere.test", "content-type": "application/json" }, body: "{}" });
  const operation = async () => { throw new Error("must not execute"); };
  assert.equal((await authenticatedJson(request(), { getUser: async () => null, origin: () => "https://example.test" }, operation)).status, 401);
  assert.equal((await authenticatedJson(request(), { getUser: async () => ({ id: randomUUID() }), origin: () => "https://example.test" }, operation)).status, 403);
});
