import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError, authenticatedJson } from "@kindle-clover/shared/catalog";
import { posCatalog } from "../src/catalog/pos.ts";
import { posInventory } from "../src/pos/inventory.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

async function fails(operation: () => unknown, status: number, field?: string) {
  await assert.rejects(async () => operation(), (error: unknown) => {
    assert.ok(error instanceof CatalogError);
    assert.equal(error.status, status);
    if (field) assert.ok(error.fields?.[field]);
    return true;
  });
}

async function fixture() {
  const context = await embeddedPrisma();
  const { db } = context;
  const catalog = posCatalog(db);
  const category = await catalog.categories.create({ name: "ตัวอย่าง" });
  const product = await catalog.products.create({ sku: "COOKIE", name: "คุกกี้ตัวอย่าง", categoryId: category.id, baseUnit: "PIECE", priceThb: "15", minStock: "2" });
  const other = await catalog.products.create({ sku: "LETTUCE", name: "ผักตัวอย่าง", categoryId: category.id, baseUnit: "KG", priceThb: "40" });
  const user = await db.user.create({ data: { email: "receipt@example.test", displayName: "Fixture" } });
  const service = posInventory(db, () => new Date("2026-12-22T12:00:00Z"));
  return { ...context, catalog, category, product, other, user, service };
}
const receipt = (items: unknown[], requestId = randomUUID()) => ({ requestId, receivedAt: "2026-12-22T10:00:00+07:00", source: "PURCHASE", reference: "fixture", items });
const line = (productId: string, quantity: string, unitCost: string, allocatedCost = "0", baseUnit = "PIECE") => ({ productId, quantity, unitCost, allocatedCost, baseUnit });

test("POS receives 10 @ 6 and 10 @ 8, preserves exact weighted average and prevents duplicate requests", async () => {
  const { db, product, user, service, close } = await fixture();
  try {
    const firstInput = receipt([line(product.id, "10", "6")]);
    const first = await service.receive(firstInput, user.id);
    assert.equal(first.totalValue, "60.000000");
    const secondInput = receipt([line(product.id, "10", "8")]);
    const second = await service.receive(secondInput, user.id);
    assert.equal(second.totalValue, "80.000000");
    const replay = await service.receive({ ...secondInput, receivedAt: "2026-12-22T03:00:00Z", items: [line(product.id, "10.000", "8.000000")] }, user.id);
    assert.equal(replay.id, second.id);
    await fails(() => service.receive({ ...secondInput, items: [line(product.id, "11", "8")] }, user.id), 409);
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([balance.quantity.toString(), balance.inventoryValue.toString(), balance.avgUnitCost.toString()], ["20", "140", "7"]);
    assert.equal(await db.receipt.count(), 2);
    assert.equal(await db.receiptItem.count(), 2);
    assert.equal(await db.stockMovement.count(), 2);
    const listed = await service.balances();
    assert.equal(listed.find(item => item.id === product.id)?.lowStock, false);
    assert.equal((await service.receipts()).total, 2);
    assert.equal((await service.movements()).total, 2);
  } finally { await close(); }
});

test("POS allocates costs, preserves line snapshots, and rounds inventory values to six places", async () => {
  const { db, catalog, category, product, other, user, service, close } = await fixture();
  try {
    const input = receipt([line(other.id, "2.5", "6.123456", "1.25", "KG"), line(product.id, "1", "6"), line(product.id, "2", "8")]);
    const result = await service.receive(input, user.id);
    assert.equal(result.totalValue, "38.558640");
    assert.deepEqual(result.items.map(item => item.lineNo), [0, 1, 2]);
    assert.equal(result.items[0].lineValue, "16.558640");
    const weight = await db.stockBalance.findUniqueOrThrow({ where: { productId: other.id } });
    assert.deepEqual([weight.quantity.toString(), weight.inventoryValue.toString(), weight.avgUnitCost.toString()], ["2.5", "16.55864", "6.623456"]);
    const cookie = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([cookie.quantity.toString(), cookie.inventoryValue.toString(), cookie.avgUnitCost.toFixed(12)], ["3", "22", "7.333333333333"]);
    await catalog.products.update(product.id, { sku: "COOKIE-NEW", name: "ชื่อใหม่", categoryId: category.id, baseUnit: "PIECE", priceThb: "18", minStock: "2", active: true });
    const historical = await service.receipt(result.id);
    assert.equal(historical.items[1].sku, "COOKIE");
    assert.equal(historical.items[1].name, "คุกกี้ตัวอย่าง");
    await assert.rejects(db.receiptItem.update({ where: { id: result.items[0].id }, data: { unitCost: "9" } }));
    await assert.rejects(db.receipt.update({ where: { id: result.id }, data: { reference: "changed" } }));
    const rounding = await service.receive(receipt([line(other.id, "0.001", "0.0005", "0", "KG")]), user.id);
    assert.equal(rounding.totalValue, "0.000001");
  } finally { await close(); }
});

test("POS receipt rejects unsupported quantities, prices, future dates, stale units and overflow", async () => {
  const { db, product, user, service, close } = await fixture();
  try {
    for (const items of [[], [line(product.id, "0", "1")], [line(product.id, "1.1234", "1")], [line(product.id, "1", "-1")], [line(product.id, "1", "1", "0.001")]]) {
      await fails(() => service.receive(receipt(items), user.id), 400);
    }
    await fails(() => service.receive({ ...receipt([line(product.id, "1", "6")]), receivedAt: "2026-12-23T10:00:00+07:00" }, user.id), 400, "receivedAt");
    await fails(() => service.receive(receipt([line(product.id, "1", "6", "0", "BOX")]), user.id), 409, "items");
    await fails(() => service.receive(receipt([line(randomUUID(), "1", "6")]), user.id), 400, "items");
    await fails(() => service.receive(receipt([line(product.id, "999999999.999", "9999999999.999999")]), user.id), 409);
    assert.equal(await db.receipt.count(), 0);
    assert.equal(await db.stockMovement.count(), 0);
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } })).quantity.toString(), "0");
  } finally { await close(); }
});

test("POS receipt transaction rolls back all lines and balances on a database failure, then permits retry", async () => {
  const { db, embedded, product, other, user, service, close } = await fixture();
  try {
    await embedded.exec(`CREATE FUNCTION pos.test_fail_movement() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.source_line = 1 THEN RAISE EXCEPTION 'fixture database failure'; END IF; RETURN NEW; END;
      $$; CREATE TRIGGER test_fail_movement BEFORE INSERT ON pos.stock_movements FOR EACH ROW EXECUTE FUNCTION pos.test_fail_movement();`);
    const input = receipt([line(product.id, "10", "6"), line(other.id, "1", "12", "0", "KG")]);
    await assert.rejects(service.receive(input, user.id));
    assert.equal(await db.receipt.count(), 0);
    assert.equal(await db.receiptItem.count(), 0);
    assert.equal(await db.stockMovement.count(), 0);
    assert.ok((await db.stockBalance.findMany()).every(balance => balance.quantity.isZero() && balance.inventoryValue.isZero()));
    await embedded.exec("DROP TRIGGER test_fail_movement ON pos.stock_movements; DROP FUNCTION pos.test_fail_movement()");
    assert.equal((await service.receive(input, user.id)).totalValue, "72.000000");
    assert.equal(await db.stockMovement.count(), 2);
  } finally { await close(); }
});

test("POS receipt API derives actor from the session and rejects cross-origin and spoofed inputs", async () => {
  const { db, product, user, service, close } = await fixture();
  try {
    const origin = "https://pos.example.test";
    let session: { id: string } | null = null;
    const auth = { getUser: async () => session, origin: () => origin };
    const input = receipt([line(product.id, "1", "6")]);
    const post = (body: unknown, requestOrigin = origin) => new Request(`${origin}/api/inventory/receipts`, { method: "POST", headers: { Origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const handle = (request: Request) => authenticatedJson(request, auth, ({ input, userId }) => service.receive(input, userId), 201);
    assert.equal((await handle(post(input))).status, 401);
    session = { id: user.id };
    assert.equal((await handle(post(input, "https://farm.example.test"))).status, 403);
    assert.equal((await handle(post({ ...input, createdById: randomUUID() }))).status, 400);
    const response = await handle(post(input));
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal((await db.receipt.findFirstOrThrow()).createdById, user.id);
    assert.equal((await db.stockMovement.findFirstOrThrow()).createdById, user.id);
  } finally { await close(); }
});

test("POS initializes an unused legacy SKU and serializes very small average costs as decimal strings", async () => {
  const { db, category, service, user, close } = await fixture();
  try {
    const product = await db.product.create({ data: { sku: "LEGACY-EMPTY", name: "Legacy fixture", categoryId: category.id, baseUnit: "KG", priceThb: "1" } });
    await service.receive(receipt([line(product.id, "999999999.999", "0", "0.01", "KG")]), user.id);
    const balance = (await service.balances()).find(item => item.id === product.id);
    assert.equal(balance?.quantity, "999999999.999");
    assert.equal(balance?.inventoryValue, "0.01");
    assert.equal(balance?.avgUnitCost, "0.00000000001");
  } finally { await close(); }
});
