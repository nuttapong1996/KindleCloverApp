import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("../../../", import.meta.url);

test("production database roles isolate Farm, POS, and read-only backup", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE kindle_migrator LOGIN;
      CREATE ROLE kindle_farm LOGIN;
      CREATE ROLE kindle_pos LOGIN;
      CREATE ROLE kindle_backup LOGIN;
      ALTER DATABASE postgres OWNER TO kindle_migrator;
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      SET ROLE kindle_migrator;
    `);
    const migrations = await readdir(new URL("packages/database/prisma/migrations/", root), { withFileTypes: true });
    for (const directory of migrations.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
      await db.exec(await readFile(new URL(`packages/database/prisma/migrations/${directory}/migration.sql`, root), "utf8"));
    }
    await db.exec("CREATE TABLE public._prisma_migrations (id text PRIMARY KEY)");
    // pg_restore --no-privileges omits the original function ACL.
    await db.exec("GRANT EXECUTE ON FUNCTION pos.lock_farm_transfer_cycle(uuid) TO PUBLIC");
    await db.exec("GRANT EXECUTE ON FUNCTION farm.guard_transferred_cost() TO PUBLIC");
    await db.exec(await readFile(new URL("docker/grant-runtime.sql", root), "utf8"));
    await db.exec("INSERT INTO shared.users(email,display_name) VALUES ('demo@example.test','Demo')");
    await db.exec("CREATE TABLE farm.future_table (value text)");
    await db.exec("SET ROLE kindle_farm");
    assert.equal((await db.query("SELECT email FROM shared.users")).rows.length, 1);
    await db.exec("INSERT INTO farm.plots(code,method) VALUES ('A','SOIL')");
    await db.query("SELECT * FROM farm.transferred_cycles");
    await assert.rejects(db.query("SELECT pos.lock_farm_transfer_cycle(gen_random_uuid())"), { code: "42501" });
    await db.exec("INSERT INTO farm.future_table(value) VALUES ('future')");
    await db.exec("INSERT INTO shared.login_attempts(bucket_key,window_started_at,attempts) VALUES ('demo',now(),1)");
    await db.exec("UPDATE shared.login_attempts SET attempts=2 WHERE bucket_key='demo'");
    await assert.rejects(db.query("UPDATE shared.users SET active=false"), { code: "42501" });
    await assert.rejects(db.query("SELECT * FROM pos.products"), { code: "42501" });
    await assert.rejects(db.exec("CREATE TABLE farm.unauthorized (id int)"), { code: "42501" });
    await db.exec("RESET ROLE; SET ROLE kindle_pos");
    await db.query("SELECT * FROM pos.farm_transfer_sources");
    assert.deepEqual((await db.query("SELECT pos.lock_farm_transfer_cycle(gen_random_uuid()) AS locked")).rows, [{ locked: false }]);
    await db.exec("INSERT INTO pos.categories(name) VALUES ('Demo')");
    await assert.rejects(db.query("SELECT * FROM farm.plots"), { code: "42501" });
    await db.exec("RESET ROLE; SET ROLE kindle_backup");
    for (const table of ["shared.users", "farm.plots", "pos.categories", "public._prisma_migrations", "farm.future_table", "pos.farm_transfers", "pos.farm_transfer_sources", "farm.transferred_cycles", "farm.daily_summaries", "pos.daily_summaries", "pos.production_batches", "pos.recipes"]) {
      await db.query(`SELECT * FROM ${table}`);
    }
    await assert.rejects(db.query("SELECT pos.lock_farm_transfer_cycle(gen_random_uuid())"), { code: "42501" });
    await assert.rejects(db.query("DELETE FROM pos.categories"), { code: "42501" });
    await assert.rejects(db.exec("CREATE TABLE public.unauthorized (id int)"), { code: "42501" });
  } finally {
    await db.close();
  }
});
