import { z } from "zod";
import { emailSchema } from "@kindle-clover/validation";
import { verifyPassword } from "./password.ts";

export const credentialsSchema = z.object({
  email: z.string().max(254).pipe(emailSchema),
  password: z.string().min(1).max(256).refine((password) => Buffer.byteLength(password, "utf8") <= 256),
});

export type Account = {
  id: string;
  email: string;
  displayName: string;
  active: boolean;
  role: "OWNER" | "MEMBER";
  sessionVersion: number;
};

type AccountCredentials = Account & { passwordHash: string | null };

export interface AuthRepository {
  consumeAttempt(email: string): Promise<boolean>;
  findByEmail(email: string): Promise<AccountCredentials | null>;
  findById(id: string): Promise<Account | null>;
}

export async function authenticateCredentials(input: unknown, repository: AuthRepository): Promise<Account | null> {
  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;
  if (!await repository.consumeAttempt(email)) return null;
  const account = await repository.findByEmail(email);
  const valid = await verifyPassword(password, account?.active ? account.passwordHash : null);
  if (!account?.active || !valid) return null;
  return { id: account.id, email: account.email, displayName: account.displayName,
    active: account.active, role: account.role, sessionVersion: account.sessionVersion };
}

export async function refreshAccount(id: string, version: number, repository: AuthRepository): Promise<Account | null> {
  const account = await repository.findById(id);
  return account?.active && account.sessionVersion === version ? account : null;
}
