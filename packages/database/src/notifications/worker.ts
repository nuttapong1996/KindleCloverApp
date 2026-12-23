import type { PrismaClient } from "../generated/client.ts";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { catalogIdSchema } from "@kindle-clover/validation";

export type Delivery = { state: "SENT"; messageId: string } | { state: "FAILED" | "UNKNOWN" };
export type Send = (content: string) => Promise<Delivery>;

export function discordSender(webhook: string): Send {
  const url = new URL(webhook);
  if (url.protocol !== "https:" || url.hostname !== "discord.com" || !url.pathname.startsWith("/api/webhooks/")) {
    throw new Error("Invalid Discord webhook URL");
  }
  url.searchParams.set("wait", "true");
  return async content => {
    try {
      const response = await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: content.slice(0, 1900), allowed_mentions: { parse: [] } }) });
      if (!response.ok) return { state: response.status >= 500 ? "UNKNOWN" : "FAILED" };
      const data = await response.json();
      return typeof data.id === "string" ? { state: "SENT", messageId: data.id } : { state: "UNKNOWN" };
    } catch { return { state: "UNKNOWN" }; }
  };
}

export async function deliver(send: Send, text: string): Promise<Delivery> {
  try { return await send(text); } catch { return { state: "UNKNOWN" }; }
}

export async function runFarmNotifications(db: PrismaClient, send: Send, now = new Date()) {
  const stale = new Date(now.getTime() - 120_000);
  await db.farmNotification.updateMany({ where: { state: "SENDING", claimedAt: { lte: stale } }, data: { state: "UNKNOWN" } });
  const pending = await db.farmNotification.findMany({ where: { state: "PENDING", dueAt: { lte: now }, channel: "DISCORD" },
    orderBy: { dueAt: "asc" }, take: 50 });
  for (const record of pending) {
    const claim = await db.farmNotification.updateMany({ where: { id: record.id, state: "PENDING" }, data: { state: "SENDING", claimedAt: new Date() } });
    if (!claim.count) continue;
    const task = await db.farmTask.findUnique({ where: { id: record.taskId }, include: { assignee: true } });
    const result: Delivery = !task || task.doneAt || task.dueAt.getTime() !== record.dueAt.getTime()
      ? { state: "FAILED" }
      : await deliver(send, `🌱 งาน Farm: ${task.title}\nกำหนด ${formatThaiDateTime(task.dueAt.toISOString())}\nผู้รับผิดชอบ: ${task.assignee?.displayName ?? "ยังไม่ระบุ"}`);
    await db.farmNotification.updateMany({ where: { id: record.id, state: "SENDING" }, data: {
      state: result.state, ...(result.state === "SENT" ? { sentAt: new Date(), messageId: result.messageId } : {}),
    } });
  }
}

export async function runPosNotifications(db: PrismaClient, send: Send, now = new Date()) {
  const stale = new Date(now.getTime() - 120_000);
  await db.notificationOutbox.updateMany({ where: { state: "SENDING", claimedAt: { lte: stale } }, data: { state: "UNKNOWN" } });
  const pending = await db.notificationOutbox.findMany({ where: { state: "PENDING", kind: "LOW_STOCK" }, orderBy: { createdAt: "asc" }, take: 50 });
  for (const record of pending) {
    const claim = await db.notificationOutbox.updateMany({ where: { id: record.id, state: "PENDING" }, data: { state: "SENDING", claimedAt: new Date() } });
    if (!claim.count) continue;
    const payload = record.payload;
    const productId = catalogIdSchema.safeParse(payload && typeof payload === "object" && !Array.isArray(payload) ? payload.productId : null);
    const product = productId.success ? await db.product.findUnique({ where: { id: productId.data }, include: { balance: true } }) : null;
    const result: Delivery = !product?.active || !product.balance || product.balance.quantity.gt(product.minStock)
      ? { state: "FAILED" }
      : await deliver(send, `🛒 สินค้าใกล้หมด: ${product.sku} · ${product.name}\nคงเหลือ ${product.balance.quantity.toFixed()} (ขั้นต่ำ ${product.minStock.toFixed()})`);
    await db.notificationOutbox.updateMany({ where: { id: record.id, state: "SENDING" }, data: {
      state: result.state, ...(result.state === "SENT" ? { sentAt: new Date(), messageId: result.messageId } : {}),
    } });
  }
}
