import { createHash } from "node:crypto";
import { getDatabase, Prisma } from "@kindle-clover/database";
import type { AuthRepository } from "./identity.ts";

const accountSelect = {
  id: true, email: true, displayName: true, active: true, role: true, sessionVersion: true,
} as const;

export function attemptQuery(key: string, windowSeconds: number, limit: number) {
  return Prisma.sql`
    INSERT INTO shared.login_attempts AS existing (bucket_key, window_started_at, attempts)
    VALUES (${key}, CURRENT_TIMESTAMP, 1)
    ON CONFLICT (bucket_key) DO UPDATE SET
      attempts = CASE
        WHEN existing.window_started_at <= CURRENT_TIMESTAMP - (${windowSeconds} * INTERVAL '1 second') THEN 1
        ELSE LEAST(existing.attempts + 1, ${limit + 1})
      END,
      window_started_at = CASE
        WHEN existing.window_started_at <= CURRENT_TIMESTAMP - (${windowSeconds} * INTERVAL '1 second') THEN CURRENT_TIMESTAMP
        ELSE existing.window_started_at
      END
    RETURNING attempts`;
}

async function consumeAttempt(email: string): Promise<boolean> {
  const db = getDatabase();
  const global = await db.$queryRaw<{ attempts: number }[]>(attemptQuery("global", 60, 30));
  if (global[0].attempts > 30) return false;
  const emailKey = `email:${createHash("sha256").update(email).digest("hex")}`;
  const result = await db.$queryRaw<{ attempts: number }[]>(attemptQuery(emailKey, 15 * 60, 5));
  await db.loginAttempt.deleteMany({ where: { windowStartedAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
  return result[0].attempts <= 5;
}

export const authRepository: AuthRepository = {
  consumeAttempt,
  findByEmail: (email) => getDatabase().user.findUnique({ where: { email }, select: { ...accountSelect, passwordHash: true } }),
  findById: (id) => getDatabase().user.findUnique({ where: { id }, select: accountSelect }),
};
