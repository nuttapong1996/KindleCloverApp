import { readFile } from "node:fs/promises";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query("BEGIN");
  // These roles are created by the production database initialization script.
  const sql = await readFile(new URL("../../../docker/grant-runtime.sql", import.meta.url), "utf8");
  await client.query(sql);
  await client.query("COMMIT");
  console.log("Runtime database permissions applied.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Database permission setup failed:", error instanceof Error ? error.name : "Unknown error");
  process.exitCode = 1;
} finally {
  await client.end();
}
