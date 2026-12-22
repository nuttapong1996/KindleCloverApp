import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabaseClient } from "../src/index.ts";
import { runFarmNotifications } from "../src/notifications/worker.ts";

const testUrl = process.env.TEST_DATABASE_URL;
test("Two workers conditionally claim one due task; uncertain delivery is not repeated", { skip: !testUrl }, async () => {
  if (!decodeURIComponent(new URL(testUrl!).pathname.slice(1)).endsWith("_test")) throw new Error("Use a dedicated test database");
  const db = createDatabaseClient(testUrl!);
  const other = createDatabaseClient(testUrl!);
  try {
    const title = randomUUID();
    const dueAt = new Date(Date.now() - 60_000);
    const task = await db.farmTask.create({ data: { title, dueAt } });
    const record = await db.farmNotification.create({ data: { taskId: task.id, dueAt } });
    let deliveries = 0;
    const send = async (message: string) => {
      if (message.includes(title)) deliveries++;
      return { state: "UNKNOWN" as const };
    };
    await Promise.all([runFarmNotifications(db, send), runFarmNotifications(other, send)]);
    await runFarmNotifications(db, send);
    assert.equal(deliveries, 1);
    assert.equal((await db.farmNotification.findUniqueOrThrow({ where: { id: record.id } })).state, "UNKNOWN");
  } finally { await Promise.all([db.$disconnect(), other.$disconnect()]); }
});
