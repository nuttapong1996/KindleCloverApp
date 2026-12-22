import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { attemptQuery } from "../src/repository.ts";

test("auth migration revokes old credentials and rate limits use atomic counters", async () => {
  const db = new PGlite();
  try {
    for (const directory of ["202612220001_initial", "202612220002_auth"]) {
      await db.exec(await readFile(new URL(`../../database/prisma/migrations/${directory}/migration.sql`, import.meta.url), "utf8"));
    }
    await db.query("INSERT INTO shared.users(email,display_name,password_hash) VALUES ('demo@example.test','Demo','fixture-hash')");
    const version = async () => (await db.query<{ session_version: number }>("SELECT session_version FROM shared.users")).rows[0].session_version;
    assert.equal(await version(), 0);
    await db.query("UPDATE shared.users SET active=false");
    assert.equal(await version(), 1);
    await db.query("UPDATE shared.users SET active=true");
    assert.equal(await version(), 2);
    await db.query("UPDATE shared.users SET password_hash='fixture-new-hash'");
    assert.equal(await version(), 3);
    await assert.rejects(db.query("UPDATE shared.users SET session_version=0"));
    const attempt = async () => {
      const sql = attemptQuery("email:demo-fixture", 900, 5);
      return (await db.query<{ attempts: number }>(sql.text, sql.values)).rows[0].attempts;
    };
    for (let count = 1; count <= 7; count++) assert.equal(await attempt(), Math.min(count, 6));
    await db.query("UPDATE shared.login_attempts SET window_started_at=now()-interval '16 minutes'");
    assert.equal(await attempt(), 1);
  } finally {
    await db.close();
  }
});
