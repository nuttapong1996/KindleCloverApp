import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { createDatabaseClient } from "../src/index.ts";
import { posCatalog } from "../src/catalog/pos.ts";
import { posInventory } from "../src/pos/inventory.ts";
import { posSales } from "../src/pos/sales.ts";

const testUrl = process.env.TEST_DATABASE_URL;
test("PostgreSQL concurrent checkout replays the same request and sells last unit only once", { skip: !testUrl }, async () => {
  const database = decodeURIComponent(new URL(testUrl!).pathname.slice(1));
  if (!database.endsWith("_test")) throw new Error("TEST_DATABASE_URL must point to a dedicated database ending in _test");
  const db = createDatabaseClient(testUrl!);
  try {
    const key = randomUUID();
    const catalog = posCatalog(db);
    const sales = posSales(db);
    const category = await catalog.categories.create({ name: `Fixture ${key}` });
    const product = await catalog.products.create({ sku: key, name: "Fixture", categoryId: category.id, priceThb: "15", baseUnit: "PIECE" });
    const channel = await sales.channels.create({ name: key, active: true, feeType: null });
    const users = await Promise.all([db.user.create({ data: { email: `${key}-a@example.test`, displayName: "Fixture A" } }), db.user.create({ data: { email: `${key}-b@example.test`, displayName: "Fixture B" } })]);
    await posInventory(db).receive({ requestId: randomUUID(), source: "PURCHASE", receivedAt: new Date().toISOString(), items: [{ productId: product.id, baseUnit: "PIECE", quantity: "2", unitCost: "6" }] }, users[0].id);
    const input = { requestId: randomUUID(), channelId: channel.id, discount: "0", method: "CASH", tenderedAmount: "15", confirmed: true, items: [{ productId: product.id, baseUnit: "PIECE", expectedPrice: "15", quantity: "1" }] };
    const [first, replay] = await Promise.all(users.map(user => sales.checkout(input, user.id)));
    assert.equal(first.id, replay.id);
    const results = await Promise.allSettled(users.map(user => sales.checkout({ ...input, requestId: randomUUID() }, user.id)));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const rejected = results.find(result => result.status === "rejected");
    assert.ok(rejected?.reason instanceof CatalogError);
    assert.equal(rejected.reason.status, 409);
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.equal(balance.quantity.toFixed(), "0");
    assert.equal(balance.inventoryValue.toFixed(), "0");
    assert.equal(await db.stockMovement.count({ where: { productId: product.id, type: "SALE" } }), 2);
    assert.equal(await db.notificationOutbox.count({ where: { kind: "LOW_STOCK", payload: { path: ["productId"], equals: product.id } } }), 1);
  } finally { await db.$disconnect(); }
});

test("PostgreSQL simultaneous voids return stock and original cost once", { skip: !testUrl }, async () => {
  const database = decodeURIComponent(new URL(testUrl!).pathname.slice(1));
  if (!database.endsWith("_test")) throw new Error("TEST_DATABASE_URL must point to a dedicated database ending in _test");
  const db = createDatabaseClient(testUrl!);
  try {
    const key = randomUUID();
    const catalog = posCatalog(db);
    const sales = posSales(db);
    const category = await catalog.categories.create({ name: `Void fixture ${key}` });
    const product = await catalog.products.create({ sku: key, name: "Fixture", categoryId: category.id, priceThb: "15", baseUnit: "PIECE" });
    const channel = await sales.channels.create({ name: key, active: true, feeType: null });
    const users = await Promise.all([db.user.create({ data: { email: `${key}-a@example.test`, displayName: "Fixture A" } }), db.user.create({ data: { email: `${key}-b@example.test`, displayName: "Fixture B" } })]);
    await posInventory(db).receive({ requestId: randomUUID(), source: "PURCHASE", receivedAt: new Date().toISOString(), items: [{ productId: product.id, baseUnit: "PIECE", quantity: "1", unitCost: "6" }] }, users[0].id);
    const bill = await sales.checkout({ requestId: randomUUID(), channelId: channel.id, discount: "0", method: "TRANSFER", confirmed: true, items: [{ productId: product.id, baseUnit: "PIECE", expectedPrice: "15", quantity: "1" }] }, users[0].id);
    const input = { requestId: randomUUID(), reason: "Fixture", refundConfirmed: true };
    const results = await Promise.allSettled(users.map(user => sales.voidBill(bill.id, { ...input, requestId: randomUUID() }, user.id)));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const rejected = results.find(result => result.status === "rejected");
    assert.ok(rejected?.reason instanceof CatalogError);
    assert.equal(rejected.reason.status, 409);
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.equal(balance.quantity.toFixed(), "1");
    assert.equal(balance.inventoryValue.toFixed(), "6");
    assert.equal(await db.saleVoid.count({ where: { saleId: bill.id } }), 1);
    assert.equal(await db.stockMovement.count({ where: { productId: product.id, type: "VOID" } }), 1);
  } finally { await db.$disconnect(); }
});
