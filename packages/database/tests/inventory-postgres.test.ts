import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabaseClient } from "../src/index.ts";
import { posCatalog } from "../src/catalog/pos.ts";
import { posInventory } from "../src/pos/inventory.ts";

const testUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL concurrent receipts serialize the same balance and request ID", { skip: !testUrl }, async () => {
  const database = decodeURIComponent(new URL(testUrl!).pathname.slice(1));
  if (!database.endsWith("_test")) throw new Error("TEST_DATABASE_URL must point to a dedicated database ending in _test");
  const db = createDatabaseClient(testUrl!);
  try {
    const key = randomUUID();
    const catalog = posCatalog(db);
    const category = await catalog.categories.create({ name: `Fixture ${key}` });
    const product = await catalog.products.create({ sku: key, name: "Fixture product", categoryId: category.id, priceThb: "15", baseUnit: "PIECE" });
    const users = await Promise.all([db.user.create({ data: { email: `${key}-a@example.test`, displayName: "Fixture A" } }), db.user.create({ data: { email: `${key}-b@example.test`, displayName: "Fixture B" } })]);
    const service = posInventory(db);
    const input = (cost: string, requestId = randomUUID()) => ({ requestId, source: "PURCHASE", receivedAt: new Date().toISOString(), items: [{ productId: product.id, baseUnit: "PIECE", quantity: "10", unitCost: cost }] });
    const sharedRequest = input("6");
    const [first, repeat] = await Promise.all([service.receive(sharedRequest, users[0].id), service.receive(sharedRequest, users[1].id)]);
    assert.equal(first.id, repeat.id);
    await Promise.all([service.receive(input("8"), users[0].id), service.receive(input("7"), users[1].id)]);
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([balance.quantity.toString(), balance.inventoryValue.toString(), balance.avgUnitCost.toString()], ["30", "210", "7"]);
    assert.equal(await db.stockMovement.count({ where: { productId: product.id } }), 3);
    assert.equal(await db.receipt.count({ where: { requestId: sharedRequest.requestId } }), 1);
  } finally { await db.$disconnect(); }
});
