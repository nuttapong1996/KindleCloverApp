import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { farmCatalog } from "../src/catalog/farm.ts";
import { posCatalog } from "../src/catalog/pos.ts";
import { farmCycles } from "../src/farm/cycles.ts";
import { farmHarvests } from "../src/farm/harvests.ts";
import { farmLogs } from "../src/farm/logs.ts";
import { posTransfers } from "../src/pos/transfers.ts";
import { posInventory } from "../src/pos/inventory.ts";
import { createDatabaseClient } from "../src/index.ts";
import type { PrismaClient } from "../src/generated/client.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

const clock = () => new Date("2026-12-22T12:00:00Z");
const fails = (fn: () => Promise<unknown>, status: number) => assert.rejects(fn, error => error instanceof CatalogError && error.status === status);
async function fixture(db: PrismaClient) {
  const key = randomUUID();
  const user = await db.user.create({ data: { email: key + "@example.test", displayName: "Fixture" } });
  const farm = farmCatalog(db);
  const variety = await farm.varieties.create({ cropName: "Salad", varietyName: key, harvestDays: 25 });
  const plot = await farm.plots.create({ code: key, method: "HYDRO" });
  const cycles = farmCycles(db, clock);
  const plan = { varietyId: variety.id, plotId: plot.id, plannedOn: "2026-12-01", sownOn: "2026-12-01" };
  const cycle = await cycles.create({ ...plan, requestId: randomUUID() });
  const cost = { requestId: randomUUID(), cycleId: cycle.id, onDate: "2026-12-01", category: "MATERIAL", amountThb: "75" };
  await farmLogs(db, clock).costs.create(cost, user.id);
  await farmHarvests(db, clock).create({ requestId: randomUUID(), cycleId: cycle.id, onDate: "2026-12-22", usableKg: "5", lostKg: "0.5" }, user.id);
  const catalog = posCatalog(db);
  const category = await catalog.categories.create({ name: key });
  const product = await catalog.products.create({ sku: key, name: "Salad", categoryId: category.id, priceThb: "30", baseUnit: "KG" });
  const piece = await catalog.products.create({ sku: key + "-P", name: "Piece", categoryId: category.id, priceThb: "30", baseUnit: "PIECE" });
  const input = { requestId: randomUUID(), cycleId: cycle.id, productId: product.id, quantityKg: "2", expectedUnitCost: "15" };
  return { user, cycle, cycles, plan, cost, product, piece, input };
}

test("Farm transfer uses final cost, prevents over-allocation and replay, and records durable status", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const { user, cycle, cycles, plan, cost, input, product, piece } = await fixture(db);
    const service = posTransfers(db);
    const send = (patch = {}) => service.create({ ...input, ...patch }, user.id);
    assert.equal((await service.sources()).length, 0);
    await fails(() => send({ requestId: randomUUID() }), 409);
    await cycles.update(cycle.id, { ...plan, closedOn: "2026-12-22" });
    assert.equal((await service.sources())[0].unitCost, "15.000000");
    await fails(() => send({ requestId: randomUUID(), expectedUnitCost: "14" }), 409);
    await fails(() => send({ requestId: randomUUID(), productId: piece.id }), 409);
    const result = await send();
    assert.equal(result.status, "COMPLETED");
    assert.deepEqual(await send({ quantityKg: "2.000" }), result);
    await fails(() => send({ quantityKg: "3" }), 409);
    const receipt = await posInventory(db).receipt(result.receiptId!);
    assert.equal(receipt.source, "FARM_TRANSFER");
    assert.equal(receipt.totalValue, "30.000000");
    assert.equal((await service.sources())[0].remainingKg, "3");
    await fails(() => send({ requestId: randomUUID(), quantityKg: "4" }), 409);
    await fails(() => farmLogs(db, clock).costs.create({ ...cost, requestId: randomUUID() }, user.id), 409);
    assert.deepEqual(await farmLogs(db, clock).costs.transferredCycleIds(), [cycle.id]);
    assert.equal((await farmLogs(db, clock).costs.create(cost, user.id)).amountThb, "75");
    const resumeId = randomUUID();
    await db.farmTransfer.create({ data: { id: resumeId, cycleId: cycle.id, productId: product.id, quantityKg: "3", expectedUnitCost: "15", createdById: user.id } });
    await send({ requestId: resumeId, quantityKg: "3" });
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([balance.quantity.toFixed(), balance.inventoryValue.toFixed()], ["5", "75"]);
    assert.equal(await db.receipt.count(), 2);
    assert.equal(await db.stockMovement.count(), 2);
    assert.equal(await db.incomeExpense.count(), 0);
    assert.equal(await db.farmTransfer.count({ where: { status: "FAILED" } }), 4);
  } finally { await close(); }
});

const testUrl = process.env.TEST_DATABASE_URL;
test("PostgreSQL locks Farm allocation across different requests and replays simultaneous transfer IDs", { skip: !testUrl }, async () => {
  if (!decodeURIComponent(new URL(testUrl!).pathname.slice(1)).endsWith("_test")) throw new Error("Use dedicated _test database");
  const db = createDatabaseClient(testUrl!);
  try {
    const { user, cycle, cycles, plan, input, product } = await fixture(db);
    await cycles.update(cycle.id, { ...plan, closedOn: "2026-12-22" });
    const service = posTransfers(db);
    const [first, second] = await Promise.all([service.create(input, user.id), service.create(input, user.id)]);
    assert.deepEqual(first, second);
    const results = await Promise.allSettled([1, 2].map(() => service.create({ ...input, requestId: randomUUID(), quantityKg: "3" }, user.id)));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(results.filter(result => result.status === "rejected" && result.reason instanceof CatalogError && result.reason.status === 409).length, 1);
    const balance = await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } });
    assert.deepEqual([balance.quantity.toFixed(), balance.inventoryValue.toFixed()], ["5", "75"]);

    const racing = await fixture(db);
    await racing.cycles.update(racing.cycle.id, { ...racing.plan, closedOn: "2026-12-22" });
    const costRace = await Promise.allSettled([
      service.create(racing.input, racing.user.id),
      farmLogs(db, clock).costs.create({ ...racing.cost, requestId: randomUUID(), amountThb: "5" }, racing.user.id),
    ]);
    assert.equal(costRace.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(costRace.filter(result => result.status === "rejected" && result.reason instanceof CatalogError && result.reason.status === 409).length, 1);
    const racingSource = (await service.sources()).find(row => row.id === racing.cycle.id)!;
    assert.equal(racingSource.unitCost, costRace[0].status === "fulfilled" ? "15.000000" : "16.000000");
  } finally { await db.$disconnect(); }
});
