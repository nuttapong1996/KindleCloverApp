import { EventEmitter } from "node:events";
import { readFile, readdir } from "node:fs/promises";
import { PGlite, type ParserOptions } from "@electric-sql/pglite";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/client.ts";

type Query = { text: string; values?: unknown[]; types?: { getTypeParser: (oid: number, format: "text") => (value: string) => unknown } };

// Keep Prisma's PostgreSQL adapter and query compiler in the test path. The test
// pool delegates sequential SQL to embedded PostgreSQL instead of opening sockets.
export async function embeddedPrisma() {
  const embedded = new PGlite();
  const migrations = await readdir(new URL("../../prisma/migrations/", import.meta.url), { withFileTypes: true });
  for (const directory of migrations.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
    await embedded.exec(await readFile(new URL(`../../prisma/migrations/${directory}/migration.sql`, import.meta.url), "utf8"));
  }
  const pool = new pg.Pool();
  const query = async (input: Query | string) => {
    const config = typeof input === "string" ? { text: input } : input;
    const parsers: ParserOptions = {};
    for (const oid of [16, 20, 21, 23, 25, 114, 700, 701, 1043, 1082, 1114, 1184, 1700, 2950, 3802]) {
      if (config.types) parsers[oid] = config.types.getTypeParser(oid, "text");
    }
    const result = await embedded.query<unknown[]>(config.text, config.values ?? [], { rowMode: "array", parsers });
    return { rows: result.rows, fields: result.fields, rowCount: result.affectedRows ?? result.rows.length };
  };
  const connection = Object.assign(new EventEmitter(), { query, release() {} });
  Object.assign(pool, { query, connect: async () => connection, end: async () => embedded.close() });
  const db = new PrismaClient({ adapter: new PrismaPg(pool, { disposeExternalPool: true }) });
  return { db, embedded, close: () => db.$disconnect() };
}
