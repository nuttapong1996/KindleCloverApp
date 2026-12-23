import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { test } from "node:test";
import { addCalendarDays, dateOnly, formatThaiDate } from "@kindle-clover/shared/dates";
import { runDailySummary, scheduledReportDate, validateDailySummaryTime } from "../src/notifications/daily.ts";
import { createDatabaseClient } from "../src/index.ts";
import { farmCatalog } from "../src/catalog/farm.ts";
import { farmCycles } from "../src/farm/cycles.ts";
import { farmLogs } from "../src/farm/logs.ts";
import { farmHarvests } from "../src/farm/harvests.ts";
import { posCatalog } from "../src/catalog/pos.ts";
import { posInventory } from "../src/pos/inventory.ts";
import { posSales } from "../src/pos/sales.ts";
import { posFinances } from "../src/pos/finances.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

test("Daily summary uses Bangkok cutoff, previous calendar day, and validates its optional schedule", () => {
  assert.equal(validateDailySummaryTime(undefined), undefined);
  assert.equal(validateDailySummaryTime(""), undefined);
  assert.equal(validateDailySummaryTime("08:00"), "08:00");
  assert.throws(() => validateDailySummaryTime("24:00"));
  assert.throws(() => validateDailySummaryTime("8:00"));
  assert.equal(scheduledReportDate(new Date("2026-12-31T23:59:00Z"), "08:00"), null);
  assert.equal(scheduledReportDate(new Date("2027-01-01T01:00:00Z"), "08:00"), "2026-12-31");
  assert.equal(scheduledReportDate(new Date("2028-03-01T01:00:00Z"), "08:00"), "2028-02-29");
});

test("Daily Farm and POS summaries use prior-day data, remain independent, and do not replay uncertain sends", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const date = "2026-12-22";
    const start = new Date("2026-12-22T05:00:00Z");
    const before = new Date("2026-12-23T00:59:00Z");
    const now = new Date("2026-12-23T01:00:00Z");
    const user = await db.user.create({ data: { email: "summary@example.test", displayName: "Fixture" } });
    const farm = farmCatalog(db);
    const variety = await farm.varieties.create({ cropName: "Salad", varietyName: "Fixture", harvestDays: 25 });
    const plot = await farm.plots.create({ code: "DAILY", method: "HYDRO" });
    const cycles = farmCycles(db, () => now);
    const plan = { varietyId: variety.id, plotId: plot.id, plannedOn: "2026-12-01", sownOn: "2026-12-01" };
    const cycle = await cycles.create({ ...plan, requestId: randomUUID() });
    await farmLogs(db, () => now).costs.create({ requestId: randomUUID(), cycleId: cycle.id, category: "MATERIAL", amountThb: "75", onDate: date }, user.id);
    await farmHarvests(db, () => now).create({ requestId: randomUUID(), cycleId: cycle.id, onDate: date, usableKg: "5", lostKg: "0.5" }, user.id);
    await cycles.update(cycle.id, { ...plan, closedOn: date });
    await db.farmTask.create({ data: { title: "Completed", dueAt: start, doneAt: start, createdAt: start } });
    await db.farmTask.create({ data: { title: "Overdue", dueAt: start, createdAt: start } });
    await db.farmTask.create({ data: { title: "Future", dueAt: now, createdAt: start } });

    const pos = posCatalog(db);
    const category = await pos.categories.create({ name: "Fixture" });
    const product = await pos.products.create({ sku: "SUMMARY", name: "Fixture", categoryId: category.id, baseUnit: "PIECE", priceThb: "15" });
    await posInventory(db, () => now).receive({ requestId: randomUUID(), source: "PURCHASE", receivedAt: start.toISOString(),
      items: [{ productId: product.id, baseUnit: "PIECE", quantity: "5", unitCost: "7" }] }, user.id);
    const sales = posSales(db, () => start);
    const channel = await sales.channels.create({ name: "Store", active: true, feeType: "PERCENT", feeRate: "10" });
    await sales.checkout({ requestId: randomUUID(), channelId: channel.id, discount: "5", method: "CASH", tenderedAmount: "100",
      confirmed: true, items: [{ productId: product.id, baseUnit: "PIECE", expectedPrice: "15", quantity: "5" }] }, user.id);
    await posFinances(db, () => now).create({ requestId: randomUUID(), direction: "EXPENSE", category: "Rent", amount: "10", onDate: date }, user.id);

    const farmMessages: string[] = [], posMessages: string[] = [];
    const farmSend = async (message: string) => { farmMessages.push(message); return { state: "SENT" as const, messageId: "farm-message" }; };
    const posSend = async (message: string) => { posMessages.push(message); return { state: "UNKNOWN" as const }; };
    // Until cutoff, no prior-day record exists.
    await runDailySummary(db, "farm", farmSend, "08:00", before);
    assert.equal(await db.farmDailySummary.count(), 0);
    await runDailySummary(db, "farm", farmSend, "08:00", now);
    await runDailySummary(db, "pos", posSend, "08:00", now);
    await runDailySummary(db, "farm", farmSend, "08:00", now);
    await runDailySummary(db, "pos", posSend, "08:00", now);
    assert.equal(farmMessages.length, 1);
    assert.equal(posMessages.length, 1);
    assert.match(farmMessages[0], /ผลผลิตใช้ได้: 5 kg/);
    assert.match(farmMessages[0], /ผลผลิตเสีย: 0\.5 kg/);
    assert.match(farmMessages[0], /ต้นทุนที่บันทึกตามวัน: 75\.00 บาท/);
    assert.match(farmMessages[0], /งานเสร็จ: 1 งาน/);
    assert.match(farmMessages[0], /งานถึงกำหนดที่ยังค้าง ณ สิ้นวัน: 1 งาน/);
    assert.match(posMessages[0], /ยอดขายสุทธิ: 70\.00 บาท/);
    assert.match(posMessages[0], /ต้นทุนขาย: 35\.00 บาท/);
    assert.match(posMessages[0], /กำไรจากรายการที่บันทึก: 18\.00 บาท/);
    assert.equal((await db.farmDailySummary.findUniqueOrThrow({ where: { reportDate: dateOnly(date) } })).messageId, "farm-message");
    assert.equal((await db.posDailySummary.findUniqueOrThrow({ where: { reportDate: dateOnly(date) } })).state, "UNKNOWN");

    const staleDate = dateOnly("2026-12-20");
    const pendingDate = dateOnly("2026-12-21");
    await db.farmDailySummary.create({ data: { reportDate: staleDate, content: "Uncertain old summary", state: "SENDING", claimedAt: new Date(now.getTime() - 130_000) } });
    await db.farmDailySummary.create({ data: { reportDate: pendingDate, content: "Pending old summary" } });
    await runDailySummary(db, "farm", farmSend, "08:00", now);
    assert.equal(farmMessages.length, 2);
    assert.equal(farmMessages[1], "Pending old summary");
    assert.equal((await db.farmDailySummary.findUniqueOrThrow({ where: { reportDate: staleDate } })).state, "UNKNOWN");
    assert.equal((await db.farmDailySummary.findUniqueOrThrow({ where: { reportDate: pendingDate } })).state, "SENT");
  } finally { await close(); }
});

const testUrl = process.env.TEST_DATABASE_URL;
test("Concurrent PostgreSQL daily workers claim a single durable summary per application/date", { skip: !testUrl }, async () => {
  if (!decodeURIComponent(new URL(testUrl!).pathname.slice(1)).endsWith("_test")) throw new Error("Use dedicated _test database");
  const db = createDatabaseClient(testUrl!);
  const other = createDatabaseClient(testUrl!);
  try {
    // Random historical date avoids collisions with persisted fixtures from earlier runs.
    let date = addCalendarDays("2000-01-01", randomInt(7300));
    while (await db.posDailySummary.findUnique({ where: { reportDate: dateOnly(date) } })) date = addCalendarDays(date, 1);
    const now = new Date(addCalendarDays(date, 1) + "T08:00:00+07:00");
    const messages: string[] = [];
    const send = async (message: string) => { if (message.includes(formatThaiDate(date))) messages.push(message); return { state: "SENT" as const, messageId: randomUUID() }; };
    await Promise.all([runDailySummary(db, "pos", send, "08:00", now), runDailySummary(other, "pos", send, "08:00", now)]);
    await runDailySummary(db, "pos", send, "08:00", now);
    assert.equal(messages.length, 1);
    assert.equal((await db.posDailySummary.findUniqueOrThrow({ where: { reportDate: dateOnly(date) } })).state, "SENT");
  } finally { await Promise.all([db.$disconnect(), other.$disconnect()]); }
});
