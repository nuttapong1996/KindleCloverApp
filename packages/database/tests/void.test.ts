import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { posCatalog } from "../src/catalog/pos.ts";
import { posInventory } from "../src/pos/inventory.ts";
import { posSales } from "../src/pos/sales.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

const clock = () => new Date("2026-12-22T17:15:00Z");
const fails = (fn: () => Promise<unknown>, status: number) => assert.rejects(fn, (error: unknown) => error instanceof CatalogError && error.status === status);
async function fixture() {
  const context = await embeddedPrisma();
  const { db } = context;
  const catalog = posCatalog(db);
  const category = await catalog.categories.create({ name: "ตัวอย่าง" });
  const product = await catalog.products.create({ sku: "COOKIE", name: "Cookie", categoryId: category.id, baseUnit: "PIECE", priceThb: "15" });
  const user = await db.user.create({ data: { email: "void@example.test", displayName: "Fixture" } });
  const inventory = posInventory(db, clock);
  for (const cost of ["6", "8"]) await inventory.receive({ requestId: randomUUID(), receivedAt: clock().toISOString(), source: "PURCHASE", items: [{ productId: product.id, baseUnit: "PIECE", quantity: "10", unitCost: cost }] }, user.id);
  const sales = posSales(db, clock);
  const channel = await sales.channels.create({ name: "หน้าร้าน", active: true, feeType: null });
  const bill = await sales.checkout({ requestId: randomUUID(), channelId: channel.id, discount: "5", method: "CASH", tenderedAmount: "100", confirmed: true, items: [{ productId: product.id, baseUnit: "PIECE", expectedPrice: "15", quantity: "5" }] }, user.id);
  return { ...context, product, user, sales, bill, inventory };
}
test("POS void requires refund confirmation, restores original COGS and preserves history", async () => {
  const { db, product, user, sales, bill, close } = await fixture();
  try {
    const input = { requestId: randomUUID(), reason: "ลูกค้าคืนสินค้า", refundConfirmed: true };
    await fails(() => sales.voidBill(bill.id, { ...input, refundConfirmed: false }, user.id), 400);
    const result = await sales.voidBill(bill.id, input, user.id);
    assert.equal(result.status, "VOIDED");
    assert.equal(result.void?.refundAmount, "70.00");
    assert.equal(result.void?.createdBy, "Fixture");
    assert.equal(result.cogs, "35.000000");
    assert.equal(result.payment?.amount, "70.00");
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([balance.quantity.toFixed(), balance.inventoryValue.toFixed(), balance.avgUnitCost.toFixed()], ["20", "140", "7"]);
    const replay = await sales.voidBill(bill.id, input, user.id);
    assert.equal(replay.void?.voidedAt, result.void?.voidedAt);
    await fails(() => sales.voidBill(bill.id, { ...input, reason: "อื่น ๆ" }, user.id), 409);
    await fails(() => sales.voidBill(bill.id, { ...input, requestId: randomUUID() }, user.id), 409);
    assert.equal(await db.saleVoid.count(), 1);
    assert.equal(await db.stockMovement.count({ where: { type: "VOID" } }), 1);
    assert.equal(await db.payment.count(), 1);
    assert.equal((await sales.history({ from: "2026-12-22", to: "2026-12-22" })).total, 0);
    assert.equal((await sales.history({ from: "2026-12-23", to: "2026-12-23", status: "VOIDED", query: "COOKIE" })).total, 1);
    assert.equal((await sales.history({ status: "PAID" })).total, 0);
    await fails(() => sales.history({ from: "2026-12-24", to: "2026-12-23" }), 400);
  } finally { await close(); }
});
test("POS void restores original value after a new receipt and rolls back on movement failure", async () => {
  const { db, embedded, product, user, sales, bill, inventory, close } = await fixture();
  try {
    await inventory.receive({ requestId: randomUUID(), receivedAt: clock().toISOString(), source: "PURCHASE", items: [{ productId: product.id, baseUnit: "PIECE", quantity: "5", unitCost: "10" }] }, user.id);
    const input = { requestId: randomUUID(), reason: "ตัวอย่าง", refundConfirmed: true };
    await embedded.exec("CREATE FUNCTION pos.fail_void() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.type = 'VOID' THEN RAISE EXCEPTION 'fixture failure'; END IF; RETURN NEW; END; $$; CREATE TRIGGER fail_void BEFORE INSERT ON pos.stock_movements FOR EACH ROW EXECUTE FUNCTION pos.fail_void();");
    await assert.rejects(() => sales.voidBill(bill.id, input, user.id));
    assert.equal(await db.saleVoid.count(), 0);
    assert.equal((await sales.bill(bill.id)).status, "PAID");
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } })).inventoryValue.toFixed(), "155");
    await embedded.exec("DROP TRIGGER fail_void ON pos.stock_movements;");
    await sales.voidBill(bill.id, input, user.id);
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([balance.quantity.toFixed(), balance.inventoryValue.toFixed(), balance.avgUnitCost.toFixed()], ["25", "190", "7.6"]);
  } finally { await close(); }
});
