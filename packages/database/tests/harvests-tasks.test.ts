import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { farmCatalog } from "../src/catalog/farm.ts";
import { farmCycles } from "../src/farm/cycles.ts";
import { farmLogs } from "../src/farm/logs.ts";
import { farmHarvests } from "../src/farm/harvests.ts";
import { farmTasks } from "../src/farm/tasks.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

const clock = () => new Date("2026-12-22T12:00:00Z");
const fails = (fn: () => Promise<unknown>, status: number) => assert.rejects(fn, (error: unknown) => error instanceof CatalogError && error.status === status);
async function fixture() {
  const context = await embeddedPrisma();
  const { db } = context;
  const user = await db.user.create({ data: { email: "farm@example.test", displayName: "Fixture" } });
  const inactive = await db.user.create({ data: { email: "inactive@example.test", displayName: "Inactive", active: false } });
  const catalog = farmCatalog(db);
  const variety = await catalog.varieties.create({ cropName: "สลัด", varietyName: "ตัวอย่าง", harvestDays: 25 });
  const plot = await catalog.plots.create({ code: "A", method: "HYDRO" });
  const cycles = farmCycles(db, clock);
  const plan = { varietyId: variety.id, plotId: plot.id, plannedOn: "2026-12-01", sownOn: "2026-12-02", transplantedOn: "2026-12-10" };
  const cycle = await cycles.create({ ...plan, requestId: randomUUID() });
  return { ...context, user, inactive, cycles, plan, cycle, harvests: farmHarvests(db, clock), tasks: farmTasks(db, clock) };
}
test("Farm harvests multiple times, replays identical requests, reports cost per kg and protects closed cycles", async () => {
  const { db, user, cycles, plan, cycle, harvests, close } = await fixture();
  try {
    const logs = farmLogs(db, clock);
    for (const [category, amountThb] of [["MATERIAL", "20"], ["WATER", "30"], ["ELECTRICITY", "15"], ["TRANSPORT", "10"]]) {
      await logs.costs.create({ requestId: randomUUID(), cycleId: cycle.id, onDate: "2026-12-01", category, amountThb }, user.id);
    }
    assert.equal((await harvests.summary())[0].costPerKg, null);
    const input = { requestId: randomUUID(), cycleId: cycle.id, onDate: "2026-12-22", usableKg: "2", lostKg: "0.5" };
    await fails(() => harvests.create({ ...input, onDate: "2026-12-09" }, user.id), 400);
    await fails(() => harvests.create({ ...input, onDate: "2026-12-23" }, user.id), 400);
    await fails(() => harvests.create({ ...input, usableKg: "0", lostKg: "0" }, user.id), 400);
    const first = await harvests.create(input, user.id);
    assert.equal((await harvests.create({ ...input, usableKg: "2.000" }, user.id)).id, first.id);
    await fails(() => harvests.create({ ...input, usableKg: "3" }, user.id), 409);
    await harvests.create({ ...input, requestId: randomUUID(), usableKg: "3", lostKg: "0" }, user.id);
    assert.equal(await db.harvest.count(), 2);
    const [summary] = await harvests.summary();
    assert.deepEqual([summary.totalCost, summary.usableKg, summary.lostKg, summary.costPerKg, summary.closedOn], ["75.00", "5", "0.5", "15.000000", null]);
    await fails(() => cycles.update(cycle.id, { ...plan, closedOn: "2026-12-21" }), 409);
    await cycles.update(cycle.id, { ...plan, closedOn: "2026-12-22" });
    assert.equal((await harvests.summary())[0].closedOn, "2026-12-22");
    assert.equal((await harvests.create(input, user.id)).id, first.id);
    await fails(() => harvests.create({ ...input, requestId: randomUUID() }, user.id), 409);
    assert.equal((await harvests.list()).length, 2);
  } finally { await close(); }
});

test("Farm tasks validate references, use Bangkok calendar, schedule durable deduplicated notifications and complete", async () => {
  const { db, user, inactive, cycle, tasks, close } = await fixture();
  try {
    const input = { requestId: randomUUID(), title: "รดน้ำ", cycleId: cycle.id, assigneeId: user.id, dueLocal: "2027-01-01T00:30", done: false };
    await fails(() => tasks.create({ ...input, assigneeId: inactive.id }), 400);
    await fails(() => tasks.create({ ...input, dueLocal: "2027-02-30T09:00" }), 400);
    const task = await tasks.create(input);
    assert.equal(task.dueAt, "2026-12-31T17:30:00.000Z");
    assert.equal((await tasks.create(input)).id, task.id);
    await fails(() => tasks.create({ ...input, title: "อื่น ๆ" }), 409);
    assert.equal((await tasks.list("2026-12")).length, 0);
    assert.equal((await tasks.list("2027-01")).length, 1);
    assert.equal(await db.farmNotification.count(), 1);
    const { requestId: unused, ...fields } = input;
    assert.equal(unused, task.id);
    await tasks.update(task.id, { ...fields, dueLocal: "2027-01-02T09:00" });
    await tasks.update(task.id, { ...fields, dueLocal: "2027-01-02T09:00" });
    assert.equal(await db.farmNotification.count(), 2);
    const done = await tasks.update(task.id, { ...fields, dueLocal: "2027-01-02T09:00", done: true });
    assert.equal(done.doneAt, clock().toISOString());
    assert.equal((await tasks.update(task.id, { ...fields, dueLocal: "2027-01-02T09:00", done: true })).doneAt, done.doneAt);
    await fails(() => tasks.update(task.id, fields), 409);
    assert.equal(await db.farmNotification.count(), 2);
  } finally { await close(); }
});
