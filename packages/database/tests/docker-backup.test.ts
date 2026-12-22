import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const scripts = fileURLToPath(new URL("../../../docker/", import.meta.url));

test("backup script publishes archives atomically and restore guards the target", async () => {
  const directory = await mkdtemp(join(tmpdir(), "kindle-backup-test-"));
  const bin = join(directory, "bin");
  const backups = join(directory, "backups");
  try {
    await mkdir(bin);
    await mkdir(backups);
    await writeFile(join(bin, "pg_dump"), `#!/bin/sh
for argument in "$@"; do
  case "$argument" in --file=*) printf 'fixture' > "\${argument#--file=}" ;; esac
done
[ "\${FAIL_DUMP:-}" != yes ]
`, { mode: 0o700 });
    await writeFile(join(bin, "pg_restore"), `#!/bin/sh
[ "\${FAIL_RESTORE:-}" != yes ] || exit 1
`, { mode: 0o700 });
    await writeFile(join(bin, "psql"), `#!/bin/sh
case "$*" in *information_schema.schemata*) printf '0\\n' ;; esac
`, { mode: 0o700 });
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, BACKUP_DIRECTORY: backups, PGHOST: "postgres", PGDATABASE: "kindle_clover", PGUSER: "test", PGPASSWORD: "fixture" };
    const run = (script: string, args: string[] = [], overrides: Record<string, string> = {}) => spawnSync("sh", [join(scripts, script), ...args], { env: { ...env, ...overrides }, encoding: "utf8" });
    assert.notEqual(run("backup.sh", [], { FAIL_DUMP: "yes" }).status, 0);
    assert.deepEqual(await readdir(backups), []);
    assert.notEqual(run("backup.sh", [], { FAIL_RESTORE: "yes" }).status, 0);
    assert.deepEqual(await readdir(backups), []);
    const success = run("backup.sh");
    assert.equal(success.status, 0, success.stderr);
    const files = await readdir(backups);
    assert.equal(files.length, 1);
    assert.match(files[0], /^kindle-clover-.*\.dump$/);
    assert.notEqual(run("restore-test.sh", [files[0]]).status, 0);
    const restoreEnv = { PGHOST: "restore-db", PGDATABASE: "kindle_restore_test" };
    assert.notEqual(run("restore-test.sh", ["../outside.dump"], restoreEnv).status, 0);
    assert.equal(run("restore-test.sh", [files[0]], restoreEnv).status, 0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
