import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const user = randomUUID();
const variety = randomUUID();
const plot = randomUUID();
const cycle = randomUUID();
const category = randomUUID();
const product = randomUUID();
const channel = randomUUID();
const sale = randomUUID();

async function rejects(sql: string, params: unknown[] = [], code = "23514") {
  await assert.rejects(db.query(sql, params), (error: unknown) => {
    assert.equal((error as { code: string }).code, code);
    return true;
  });
}

before(async () => {
  const migration = await readFile(new URL("../prisma/migrations/202612220001_initial/migration.sql", import.meta.url), "utf8");
  await db.exec(migration);
  await db.query("INSERT INTO shared.users(id,email,display_name) VALUES ($1,'test@example.test','Test')", [user]);
  await db.query("INSERT INTO farm.varieties(id,crop_name,variety_name,harvest_days) VALUES ($1,'lettuce','demo',25)", [variety]);
  await db.query("INSERT INTO farm.plots(id,code,method) VALUES ($1,'DEMO','SOIL')", [plot]);
  await db.query("INSERT INTO farm.cycles(id,variety_id,plot_id,planned_on,sown_on,harvest_days) VALUES ($1,$2,$3,'2026-12-21','2026-12-21',25)", [cycle, variety, plot]);
  await db.query("INSERT INTO pos.categories(id,name) VALUES ($1,'demo')", [category]);
  await db.query("INSERT INTO pos.products(id,category_id,sku,name,base_unit,price_thb) VALUES ($1,$2,'DEMO','Cookie','PIECE',15)", [product, category]);
  await db.query("INSERT INTO pos.sales_channels(id,name) VALUES ($1,'demo')", [channel]);
});

after(async () => db.close());

test("initial migration creates all 22 tables across three schemas", async () => {
  const result = await db.query<{ table_schema: string; count: number }>(
    "SELECT table_schema, count(*)::int AS count FROM information_schema.tables WHERE table_schema IN ('shared','farm','pos') AND table_type = 'BASE TABLE' GROUP BY table_schema ORDER BY table_schema",
  );
  assert.deepEqual(result.rows, [
    { table_schema: "farm", count: 8 }, { table_schema: "pos", count: 13 }, { table_schema: "shared", count: 1 },
  ]);
});

test("shared accounts require normalized unique emails", async () => {
  await rejects("INSERT INTO shared.users(email,display_name) VALUES ('TEST@example.test','demo')");
  await rejects("INSERT INTO shared.users(email,display_name) VALUES ('test@example.test','demo')", [], "23505");
});

test("Farm validates date order, pH, EC and costs", async () => {
  await rejects("UPDATE farm.cycles SET transplanted_on='2026-12-20' WHERE id=$1", [cycle]);
  await rejects("INSERT INTO farm.activities(cycle_id,on_date,kind,ph,created_by_id,request_id) VALUES ($1,'2026-12-21','PH_EC',15,$2,$3)", [cycle,user,randomUUID()]);
  await rejects("INSERT INTO farm.activities(cycle_id,on_date,kind,ec_ms_cm,created_by_id,request_id) VALUES ($1,'2026-12-21','PH_EC',-1,$2,$3)", [cycle,user,randomUUID()]);
  await rejects("INSERT INTO farm.costs(cycle_id,on_date,category,amount_thb,created_by_id,request_id) VALUES ($1,'2026-12-20','MATERIAL',0,$2,$3)", [cycle,user,randomUUID()]);
  await db.query("INSERT INTO farm.costs(cycle_id,on_date,category,amount_thb,created_by_id,request_id) VALUES ($1,'2026-12-20','MATERIAL',75,$2,$3)", [cycle,user,randomUUID()]);
});

test("Farm harvest requests are unique and closed cycles reject harvests", async () => {
  const request = randomUUID();
  const sql = "INSERT INTO farm.harvests(cycle_id,on_date,usable_kg,lost_kg,created_by_id,request_id) VALUES ($1,'2027-01-15',$2,$3,$4,$5)";
  await rejects(sql, [cycle,0,0,user,randomUUID()]);
  await db.query(sql, [cycle,2,0.5,user,request]);
  await rejects(sql, [cycle,2,0.5,user,request], "23505");
  await db.query(sql, [cycle,3,0,user,randomUUID()]);
  await rejects("UPDATE farm.cycles SET closed_on='2027-01-14' WHERE id=$1", [cycle]);
  await db.query("UPDATE farm.cycles SET closed_on='2027-01-15' WHERE id=$1", [cycle]);
  await rejects(sql, [cycle,1,0,user,randomUUID()]);
  await rejects("UPDATE farm.cycles SET closed_on=NULL WHERE id=$1", [cycle]);
  const result = await db.query<{ cost: string }>("SELECT (SELECT sum(amount_thb) FROM farm.costs WHERE cycle_id=$1) / (SELECT sum(usable_kg) FROM farm.harvests WHERE cycle_id=$1) AS cost", [cycle]);
  assert.equal(Number(result.rows[0].cost), 15);
});

test("POS rejects negative inventory, zero-quantity stock value and duplicate movements", async () => {
  await rejects("INSERT INTO pos.stock_balances(product_id,quantity,inventory_value) VALUES ($1,-1,0)", [product]);
  await rejects("INSERT INTO pos.stock_balances(product_id,quantity,inventory_value) VALUES ($1,0,1)", [product]);
  await db.query("INSERT INTO pos.stock_balances(product_id,quantity,avg_unit_cost,inventory_value) VALUES ($1,20,7,140)", [product]);
  const source = randomUUID();
  const request = randomUUID();
  const sql = "INSERT INTO pos.stock_movements(product_id,type,quantity_delta,value_delta,source_type,source_id,source_line,request_id,created_by_id) VALUES ($1,'RECEIPT',10,60,'RECEIPT',$2,0,$3,$4)";
  await db.query(sql,[product,source,request,user]);
  await rejects(sql,[product,source,request,user],"23505");
  await rejects("UPDATE pos.stock_movements SET value_delta=50 WHERE source_id=$1",[source]);
  await rejects("DELETE FROM pos.stock_movements WHERE source_id=$1",[source]);
});

test("POS sale snapshots, payment checks and void uniqueness", async () => {
  const request = randomUUID();
  await db.query("INSERT INTO pos.sales(id,bill_no,sold_at,channel_id,subtotal,discount,total,fee,cogs,request_id,request_hash,created_by_id) VALUES ($1,'DEMO-1',now(),$2,75,5,70,7,35,$3,'hash',$4)",[sale,channel,request,user]);
  await rejects("INSERT INTO pos.sales(bill_no,sold_at,channel_id,subtotal,discount,total,fee,cogs,request_id,request_hash,created_by_id) VALUES ('DEMO-2',now(),$1,75,5,70,7,35,$2,'hash',$3)",[channel,request,user],"23505");
  await db.query("INSERT INTO pos.sale_items(sale_id,product_id,product_name_snapshot,sku_snapshot,unit_snapshot,quantity,unit_price,line_discount,line_total,cogs) VALUES ($1,$2,'Cookie','DEMO','PIECE',5,15,5,70,35)",[sale,product]);
  await rejects("INSERT INTO pos.payments(sale_id,method,amount,tendered_amount,change_amount) VALUES ($1,'CASH',70,100,20)",[sale]);
  await db.query("INSERT INTO pos.payments(sale_id,method,amount,tendered_amount,change_amount) VALUES ($1,'CASH',70,100,30)",[sale]);
  await rejects("INSERT INTO pos.payments(sale_id,method,amount) VALUES ($1,'TRANSFER',70)",[sale],"23505");
  await rejects("UPDATE pos.sales SET total=60 WHERE id=$1",[sale]);
  await rejects("DELETE FROM pos.sales WHERE id=$1",[sale]);
  await db.query("INSERT INTO pos.voids(sale_id,reason,voided_at,created_by_id,request_id) VALUES ($1,'demo refund',now(),$2,$3)",[sale,user,randomUUID()]);
  await db.query("UPDATE pos.sales SET status='VOIDED' WHERE id=$1",[sale]);
  await rejects("INSERT INTO pos.voids(sale_id,reason,voided_at,created_by_id,request_id) VALUES ($1,'demo refund',now(),$2,$3)",[sale,user,randomUUID()],"23505");
  await rejects("UPDATE pos.sales SET status='PAID' WHERE id=$1",[sale]);
});

test("linked expenses and notification keys reject duplicates", async () => {
  const source = randomUUID();
  const sql = "INSERT INTO pos.income_expense(direction,category,amount,on_date,source_type,source_id,created_by_id,request_id) VALUES ('EXPENSE','TRANSPORT',10,'2026-12-22','RECEIPT',$1,$2,$3)";
  await db.query(sql,[source,user,randomUUID()]);
  await rejects(sql,[source,user,randomUUID()],"23505");
  await db.query("INSERT INTO pos.notification_outbox(kind,deduplication_key,payload) VALUES ('LOW_STOCK','demo','{}')");
  await rejects("INSERT INTO pos.notification_outbox(kind,deduplication_key,payload) VALUES ('LOW_STOCK','demo','{}')",[],"23505");
});

test("a failed transaction rolls back stock updates", async () => {
  await assert.rejects(db.transaction(async (tx) => {
    await tx.query("UPDATE pos.stock_balances SET quantity=15,inventory_value=105 WHERE product_id=$1", [product]);
    await tx.query("UPDATE pos.stock_balances SET quantity=-1 WHERE product_id=$1", [product]);
  }));
  const result = await db.query<{ quantity: string; inventory_value: string }>("SELECT quantity,inventory_value FROM pos.stock_balances WHERE product_id=$1",[product]);
  assert.equal(Number(result.rows[0].quantity),20);
  assert.equal(Number(result.rows[0].inventory_value),140);
});
