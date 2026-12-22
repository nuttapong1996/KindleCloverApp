import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client.ts";

export { Prisma } from "./generated/client.ts";
export * from "./generated/enums.ts";

export function createDatabaseClient(connectionString: string): PrismaClient {
  if (!connectionString) throw new Error("DATABASE_URL is required");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globalForDatabase = globalThis as typeof globalThis & { kindleDatabase?: PrismaClient };

export function getDatabase(): PrismaClient {
  if (!globalForDatabase.kindleDatabase) {
    globalForDatabase.kindleDatabase = createDatabaseClient(process.env.DATABASE_URL ?? "");
  }
  return globalForDatabase.kindleDatabase;
}
