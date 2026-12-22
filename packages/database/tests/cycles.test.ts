import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError, catalogHandlers } from "@kindle-clover/shared/catalog";
import { farmCatalog } from "../src/catalog/farm.ts";
import { farmCycles } from "../src/farm/cycles.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

async function fails(operation: () => unknown, status: number, field?: string) {
  await assert.rejects(async () => operation(), (error: unknown) => {
    assert.ok(error instanceof CatalogError);
    assert.equal(error.status, status);
    if (field) assert.ok(error.fields?.[field]);
    return true;
  });
}

test("Farm cycle dates use actual sowing, snapshots, adjustable harvest dates and idempotent creation", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    let clock = new Date("2026-12-21T10:00:00Z");
    const catalog = farmCatalog(db);
    const variety = await catalog.varieties.create({ cropName: "สลัด", varietyName: "กรีนโอ๊ค", harvestDays: 25 });
    const plot = await catalog.plots.create({ code: "DEMO", method: "SOIL" });
    const service = farmCycles(db, () => clock);
    const input = { varietyId: variety.id, plotId: plot.id, plannedOn: "2026-12-20", sownOn: "2026-12-21", requestId: randomUUID() };
    const cycle = await service.create(input);
    assert.equal(cycle.ageDays, 0);
    assert.equal(cycle.expectedHarvestOn, "2027-01-15");
    assert.equal(cycle.harvestDays, 25);
    assert.equal((await service.create(input)).id, cycle.id);
    await fails(() => service.create({ ...input, plannedOn: "2026-12-19" }), 409);
    assert.equal(await db.cycle.count(), 1);
    await catalog.varieties.update(variety.id, { cropName: "สลัด", varietyName: "กรีนโอ๊ค", harvestDays: 40 });
    clock = new Date("2026-12-30T17:00:00Z");
    const update = { varietyId: input.varietyId, plotId: input.plotId, plannedOn: input.plannedOn, sownOn: input.sownOn };
    const transplanted = await service.update(cycle.id, { ...update, transplantedOn: "2026-12-29" });
    assert.equal(transplanted.ageDays, 10);
    assert.equal(transplanted.expectedHarvestOn, "2027-01-15");
    assert.equal(transplanted.harvestDays, 25);
    const adjusted = await service.update(cycle.id, { ...update, transplantedOn: "2026-12-29", expectedHarvestOverride: "2027-01-20" });
    assert.equal(adjusted.expectedHarvestOverride, "2027-01-20");
    assert.equal(adjusted.expectedHarvestOn, "2027-01-20");
    assert.equal((await service.update(cycle.id, { ...update, transplantedOn: "2026-12-29", expectedHarvestOverride: "" })).expectedHarvestOn, "2027-01-15");
  } finally { await close(); }
});

test("Farm plans require active plots, allow empty plan corrections and protect growing and closed cycles", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const catalog = farmCatalog(db);
    const variety = await catalog.varieties.create({ cropName: "สลัด", varietyName: "ตัวอย่าง", harvestDays: 25 });
    const other = await catalog.varieties.create({ cropName: "สลัด", varietyName: "อีกสายพันธุ์", harvestDays: 30 });
    const plot = await catalog.plots.create({ code: "A", method: "HYDRO" });
    const inactive = await catalog.plots.create({ code: "B", method: "SOIL", active: false });
    const service = farmCycles(db, () => new Date("2027-01-20T05:00:00Z"));
    const fields = { varietyId: variety.id, plotId: plot.id, plannedOn: "2026-12-21" };
    await fails(() => service.create({ ...fields, plotId: inactive.id, requestId: randomUUID() }), 409, "plotId");
    await fails(() => service.create({ ...fields, sownOn: "2027-01-21", requestId: randomUUID() }), 400, "sownOn");
    await fails(() => service.create({ ...fields, transplantedOn: "2026-12-21", requestId: randomUUID() }), 400, "transplantedOn");
    await fails(() => service.create({ ...fields, expectedHarvestOverride: "2026-12-20", requestId: randomUUID() }), 400, "expectedHarvestOverride");
    const plan = await service.create({ ...fields, requestId: randomUUID() });
    assert.equal(plan.status, "PLANNED");
    assert.equal(plan.ageDays, null);
    const corrected = await service.update(plan.id, { ...fields, varietyId: other.id });
    assert.equal(corrected.harvestDays, 30);
    const growing = { ...fields, varietyId: other.id, sownOn: "2026-12-21", transplantedOn: "2026-12-29" };
    await service.update(plan.id, growing);
    await fails(() => service.update(plan.id, { ...growing, varietyId: variety.id }), 409);
    await catalog.plots.update(plot.id, { code: "A", method: "HYDRO", active: false });
    const actor = await db.user.create({ data: { email: "cycle@example.test", displayName: "Fixture" } });
    await db.harvest.create({ data: { cycleId: plan.id, onDate: new Date("2027-01-15"), usableKg: "2", lostKg: "0", createdById: actor.id, requestId: randomUUID() } });
    await fails(() => service.update(plan.id, { ...growing, closedOn: "2027-01-14" }), 409);
    await fails(() => service.update(plan.id, { ...growing, sownOn: null, transplantedOn: null }), 409);
    const closure = { ...growing, closedOn: "2027-01-15" };
    const closed = await service.update(plan.id, closure);
    assert.equal(closed.status, "CLOSED");
    assert.equal(closed.ageDays, 25);
    assert.equal((await service.update(plan.id, closure)).id, plan.id);
    await fails(() => service.update(plan.id, growing), 409);
    await assert.rejects(db.harvest.create({ data: { cycleId: plan.id, onDate: new Date("2027-01-16"), usableKg: "1", lostKg: "0", createdById: actor.id, requestId: randomUUID() } }));
  } finally { await close(); }
});

test("Farm cycle API protects writes and replays using the same request ID", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const catalog = farmCatalog(db);
    const variety = await catalog.varieties.create({ cropName: "ผัก", varietyName: "ตัวอย่าง", harvestDays: 10 });
    const plot = await catalog.plots.create({ code: "A", method: "SOIL" });
    const origin = "https://farm.example.test";
    let user: { id: string } | null = null;
    const api = catalogHandlers({ getUser: async () => user, origin: () => origin, resource: () => farmCycles(db, () => new Date("2026-12-22T00:00:00Z")) });
    const input = { varietyId: variety.id, plotId: plot.id, plannedOn: "2026-12-22", requestId: randomUUID() };
    const post = (requestOrigin = origin) => new Request(`${origin}/api/cycles`, { method: "POST", headers: { Origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify(input) });
    assert.equal((await api.POST(post())).status, 401);
    user = { id: randomUUID() };
    assert.equal((await api.POST(post("https://pos.example.test"))).status, 403);
    const result = await api.POST(post());
    assert.equal(result.status, 201);
    const first = await result.json();
    const repeat = await (await api.POST(post())).json();
    assert.equal(first.id, repeat.id);
    assert.equal(await db.cycle.count(), 1);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
  } finally { await close(); }
});
