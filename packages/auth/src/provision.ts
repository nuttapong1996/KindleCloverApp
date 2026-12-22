import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { getDatabase } from "@kindle-clover/database";
import { emailSchema } from "@kindle-clover/validation";
import { hashPassword, validNewPassword } from "./password.ts";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

class AccountInputError extends Error {}

async function readInput(): Promise<string> {
  if (process.stdin.isTTY) throw new AccountInputError("Supply account details through standard input as documented in README.md");
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    const buffer = Buffer.from(chunk);
    length += buffer.length;
    if (length > 2048) throw new AccountInputError("Account input exceeds 2048 bytes");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function run() {
  const [command, replace] = process.argv.slice(2);
  if (command !== "provision" && command !== "disable") throw new AccountInputError("Use provision [--replace] or disable");
  if (replace && (command !== "provision" || replace !== "--replace")) throw new AccountInputError("Invalid account command option");
  const input = await readInput();
  const [rawEmail, displayName, role, password, ...extra] = input.split("\n");
  const parsedEmail = emailSchema.safeParse(rawEmail);
  if (!parsedEmail.success) throw new AccountInputError("Invalid account email");
  const email = parsedEmail.data;
  if (command === "provision" && (!displayName?.trim() || (role !== "OWNER" && role !== "MEMBER") ||
      !password || !validNewPassword(password) || extra.length > 0)) {
    throw new AccountInputError("Provide email, display name, OWNER or MEMBER, and a password of at least 12 characters (up to 256 bytes)");
  }
  const db = getDatabase();
  try {
    if (command === "disable") {
      await db.user.update({ where: { email }, data: { active: false } });
      console.log("Account disabled.");
    } else {
      const passwordHash = await hashPassword(password);
      const data = { email, displayName: displayName.trim(), role: role === "OWNER" ? "OWNER" as const : "MEMBER" as const, passwordHash, active: true };
      if (replace === "--replace") await db.user.upsert({ where: { email }, create: data, update: data });
      else await db.user.create({ data });
      console.log("Account provisioned.");
    }
  } finally {
    await db.$disconnect();
  }
}

try {
  await run();
} catch (error) {
  // Database error messages may contain query arguments, so log only their type.
  console.error("Account command failed:", error instanceof AccountInputError ? error.message : error instanceof Error ? error.name : "Unknown error");
  process.exitCode = 1;
}
