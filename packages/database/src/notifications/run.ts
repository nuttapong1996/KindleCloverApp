import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createDatabaseClient } from "../index.ts";
import { discordSender, runFarmNotifications, runPosNotifications } from "./worker.ts";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)), quiet: true });
const farmWebhook = process.env.FARM_DISCORD_WEBHOOK_URL;
const posWebhook = process.env.POS_DISCORD_WEBHOOK_URL;
const jobs = [
  { webhook: farmWebhook, connection: process.env.FARM_DATABASE_URL ?? process.env.DATABASE_URL, run: runFarmNotifications },
  { webhook: posWebhook, connection: process.env.POS_DATABASE_URL ?? process.env.DATABASE_URL, run: runPosNotifications },
].filter(job => job.webhook).map(job => ({
  db: createDatabaseClient(job.connection ?? ""), send: discordSender(job.webhook!), run: job.run,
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
    }));
    if (process.argv.includes("--once")) break;
    if (!stopping) await delay(15_000);
  } while (!stopping);
} finally { await Promise.all(jobs.map(job => job.db.$disconnect())); }
