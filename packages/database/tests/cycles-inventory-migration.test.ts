import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

async function migration(db: PGlite, directory: string) {
  await db.exec(await readFile(new URL(`../prisma/migrations/${directory}/migration.sql`, import.meta.url), "utf8"));
}

test("cycles and inventory migration preserves legacy dates and backfills receipt snapshots", async () => {
  const db = new PGlite();
  try {
    await migration(db, "202612220001_initial");
    await migration(db, "202612220002_auth");
    await db.exec(`
      INSERT INTO shared.users(email,display_name) VALUES ('legacy@example.test','Legacy fixture');
      INSERT INTO farm.varieties(crop_name,variety_name,harvest_days) VALUES ('Crop','Variety',25);
      INSERT INTO farm.plots(code,method) VALUES ('A','SOIL');
      INSERT INTO farm.cycles(variety_id,plot_id,planned_on,harvest_days,expected_harvest_on)
      SELECT v.id,p.id,'2026-12-21',25,'2027-01-20' FROM farm.varieties v CROSS JOIN farm.plots p;
      INSERT INTO pos.categories(name) VALUES ('Demo');
      INSERT INTO pos.products(sku,name,category_id,base_unit,price_thb) SELECT 'LEGACY','Legacy item',id,'KG',10 FROM pos.categories;
      INSERT INTO pos.receipts(receipt_no,received_at,source,request_id,request_hash,created_by_id)
      SELECT 'LEGACY-RECEIPT',now(),'PURCHASE',gen_random_uuid(),'legacy',id FROM shared.users;
      INSERT INTO pos.receipt_items(receipt_id,product_id,quantity,unit_cost,allocated_cost,created_at)
      SELECT r.id,p.id,1,6,0,'2026-12-21T00:00:00Z' FROM pos.receipts r CROSS JOIN pos.products p;
      INSERT INTO pos.receipt_items(receipt_id,product_id,quantity,unit_cost,allocated_cost,created_at)
      SELECT r.id,p.id,2,8,0,'2026-12-22T00:00:00Z' FROM pos.receipts r CROSS JOIN pos.products p;
    `);
    await migration(db, "202612220003_cycles_inventory");
    const cycle = (await db.query<{ expected_harvest_manual: boolean; request_id: string | null; expected: string }>("SELECT expected_harvest_manual,request_id,expected_harvest_on::text AS expected FROM farm.cycles")).rows[0];
    assert.deepEqual(cycle, { expected_harvest_manual: true, request_id: null, expected: "2027-01-20" });
    const items = (await db.query<{ line_no: number; sku_snapshot: string; product_name_snapshot: string; unit_snapshot: string }>("SELECT line_no,sku_snapshot,product_name_snapshot,unit_snapshot FROM pos.receipt_items ORDER BY line_no")).rows;
    assert.deepEqual(items, [0, 1].map(line_no => ({ line_no, sku_snapshot: "LEGACY", product_name_snapshot: "Legacy item", unit_snapshot: "KG" })));
    await assert.rejects(db.query("UPDATE pos.receipt_items SET unit_cost=0"), { code: "23514" });
    await assert.rejects(db.query("DELETE FROM pos.receipts"), { code: "23514" });
  } finally { await db.close(); }
});
