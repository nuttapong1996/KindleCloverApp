import { formatDecimal, type Application } from "@kindle-clover/shared";
import { addCalendarDays, bangkokDateTimeLocal, dateOnly, formatThaiDate } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { posFinances } from "../pos/finances.ts";
import { deliver, type Send } from "./worker.ts";

export function validateDailySummaryTime(value: string | undefined) {
  if (!value) return undefined;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error("DISCORD_DAILY_SUMMARY_TIME must use HH:mm (Asia/Bangkok)");
  return value;
}

export function scheduledReportDate(now: Date, time: string): string | null {
  const local = bangkokDateTimeLocal(now);
  return local.slice(11) >= time ? addCalendarDays(local.slice(0, 10), -1) : null;
}

const money = (value: string) => formatDecimal(value, 2) + " บาท";

async function farmSummary(db: PrismaClient, date: string) {
  const onDate = dateOnly(date);
  const start = new Date(`${date}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 86_400_000);
  const [harvest, costs, closed, completed, outstanding] = await db.$transaction([
    db.harvest.aggregate({ where: { onDate }, _sum: { usableKg: true, lostKg: true } }),
    db.farmCost.aggregate({ where: { onDate }, _sum: { amountThb: true } }),
    db.cycle.count({ where: { closedOn: onDate } }),
    db.farmTask.count({ where: { doneAt: { gte: start, lt: end } } }),
    db.farmTask.count({ where: { dueAt: { lt: end }, createdAt: { lt: end }, OR: [{ doneAt: null }, { doneAt: { gte: end } }] } }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return [
    `🌱 สรุป Farm ประจำวันที่ ${formatThaiDate(date)}`,
    `ผลผลิตใช้ได้: ${formatDecimal(harvest._sum.usableKg?.toFixed() ?? "0")} kg`,
    `ผลผลิตเสีย: ${formatDecimal(harvest._sum.lostKg?.toFixed() ?? "0")} kg`,
    `ต้นทุนที่บันทึกตามวัน: ${money(costs._sum.amountThb?.toFixed(2) ?? "0")}`,
    `ปิดรอบปลูก: ${closed} รอบ`,
    `งานเสร็จ: ${completed} งาน`,
    `งานถึงกำหนดที่ยังค้าง ณ สิ้นวัน: ${outstanding} งาน`,
  ].join("\n");
}

async function posSummary(db: PrismaClient, date: string) {
  const report = await posFinances(db).report({ from: date, to: date });
  return [
    `🛒 สรุป POS ประจำวันที่ ${formatThaiDate(date)}`,
    `ยอดขายสุทธิ: ${money(report.netSales)}`,
    `ต้นทุนขาย: ${money(report.cogs)}`,
    `กำไรขั้นต้น: ${money(report.grossProfit)}`,
    `ค่าธรรมเนียม: ${money(report.fees)}`,
    `รายรับอื่น: ${money(report.income)}`,
    `รายจ่ายอื่น: ${money(report.expense)}`,
    `ผลต่างสต๊อก / ผลิตเสียทั้งหมด: ${money(report.stockLoss)}`,
    `กำไรจากรายการที่บันทึก: ${money(report.profit)}`,
  ].join("\n");
}

export async function runDailySummary(db: PrismaClient, application: Application, send: Send, time: string, now = new Date()) {
  // Static table identifiers keep Farm/POS runtime roles inside their respective schemas.
  const table = application === "farm" ? Prisma.sql`farm.daily_summaries` : Prisma.sql`pos.daily_summaries`;
  const stale = new Date(now.getTime() - 120_000);
  await db.$executeRaw`UPDATE ${table} SET state = 'UNKNOWN' WHERE state = 'SENDING' AND claimed_at <= ${stale}`;
  const date = scheduledReportDate(now, time);
  if (date) {
    const reportDate = dateOnly(date);
    const existing = await db.$queryRaw<{ report_date: Date }[]>`SELECT report_date FROM ${table} WHERE report_date = ${reportDate}::date`;
    if (!existing.length) {
      const content = application === "farm" ? await farmSummary(db, date) : await posSummary(db, date);
      await db.$executeRaw`INSERT INTO ${table} (report_date, content) VALUES (${reportDate}::date, ${content}) ON CONFLICT (report_date) DO NOTHING`;
    }
  }
  const pending = await db.$queryRaw<{ report_date: Date; content: string }[]>`
    SELECT report_date, content FROM ${table} WHERE state = 'PENDING' ORDER BY report_date LIMIT 10`;
  for (const record of pending) {
    const claimed = await db.$executeRaw`UPDATE ${table} SET state = 'SENDING', claimed_at = ${now}
      WHERE report_date = ${record.report_date}::date AND state = 'PENDING'`;
    if (!claimed) continue;
    const result = await deliver(send, record.content);
    const sentAt = result.state === "SENT" ? new Date() : null;
    const messageId = result.state === "SENT" ? result.messageId : null;
    await db.$executeRaw`UPDATE ${table} SET state = ${result.state}::shared."NotificationState", sent_at = ${sentAt}, message_id = ${messageId}
      WHERE report_date = ${record.report_date}::date AND state = 'SENDING'`;
  }
}
