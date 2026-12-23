import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createDatabaseClient } from "../index.ts";
import { runDailySummary, validateDailySummaryTime } from "./daily.ts";
import { discordSender, runFarmNotifications, runPosNotifications } from "./worker.ts";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });
const farmWebhook = process.env.FARM_DISCORD_WEBHOOK_URL;
const posWebhook = process.env.POS_DISCORD_WEBHOOK_URL;
const dailyTime = validateDailySummaryTime(process.env.DISCORD_DAILY_SUMMARY_TIME);
const jobs = [
  { application: "farm" as const, webhook: farmWebhook, connection: process.env.FARM_DATABASE_URL ?? process.env.DATABASE_URL, run: runFarmNotifications },
  { application: "pos" as const, webhook: posWebhook, connection: process.env.POS_DATABASE_URL ?? process.env.DATABASE_URL, run: runPosNotifications },
].filter(job => job.webhook).map(job => ({
  application: job.application, db: createDatabaseClient(job.connection ?? ""), send: discordSender(job.webhook!), run: job.run,
}));
if (!jobs.length) throw new Error("Set FARM_DISCORD_WEBHOOK_URL or POS_DISCORD_WEBHOOK_URL");
let stopping = false;
process.once("SIGINT", () => { stopping = true; });
process.once("SIGTERM", () => { stopping = true; });
try {
  do {
    await Promise.all(jobs.map(async job => {
      try { await job.run(job.db, job.send); }
      catch (error) { console.error("Notification worker failed:", error instanceof Error ? error.name : "Unknown error"); }
      if (dailyTime) {
        try { await runDailySummary(job.db, job.application, job.send, dailyTime); }
        catch (error) { console.error("Daily summary worker failed:", error instanceof Error ? error.name : "Unknown error"); }
      }
    }));
    if (process.argv.includes("--once")) break;
    if (!stopping) await delay(15_000);
  } while (!stopping);
} finally { await Promise.all(jobs.map(job => job.db.$disconnect())); }
