import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CatalogError, catalogHandlers } from "@kindle-clover/shared/catalog";
import { farmCatalog } from "../src/catalog/farm.ts";
import { posCatalog } from "../src/catalog/pos.ts";
import { embeddedPrisma } from "./helpers/embedded-prisma.ts";

async function fails(operation: () => unknown, status: number, field?: string) {
  await assert.rejects(async () => operation(), (error: unknown) => {
    assert.ok(error instanceof CatalogError);
    assert.equal(error.status, status);
    if (field) assert.ok(error.fields?.[field]);
    return true;
  });
}

test("Farm varieties validate, create, edit and preserve harvest-day snapshots", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const { varieties, plots } = farmCatalog(db);
    const input = { cropName: " ผักสลัด ", varietyName: "กรีนโอ๊ค", harvestDays: 25 };
    const variety = await varieties.create(input);
    assert.equal(variety.cropName, "ผักสลัด");
    await fails(() => varieties.create(input), 409);
    await fails(() => varieties.create({ ...input, harvestDays: 0 }), 400, "harvestDays");
    await fails(() => varieties.create({ ...input, harvestDays: 2.5 }), 400, "harvestDays");
    await fails(() => varieties.create({ ...input, varietyName: " " }), 400, "varietyName");
    const plot = await plots.create({ code: "SOIL-A", method: "SOIL" });
    const cycle = await db.cycle.create({ data: { varietyId: variety.id, plotId: plot.id, plannedOn: new Date("2026-12-21"), harvestDays: variety.harvestDays } });
    await varieties.update(variety.id, { ...input, harvestDays: 30 });
    assert.equal((await varieties.list())[0].harvestDays, 30);
    assert.equal((await db.cycle.findUniqueOrThrow({ where: { id: cycle.id } })).harvestDays, 25);
    await fails(() => varieties.update(randomUUID(), input), 404);
    await fails(() => varieties.update("invalid", input), 400);
  } finally { await close(); }
});

test("Farm plots allow soil and hydro, protect historical methods and preserve inactive plots", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const { plots, varieties } = farmCatalog(db);
    const plot = await plots.create({ code: " A-01 ", method: "SOIL" });
    assert.deepEqual({ code: plot.code, method: plot.method, active: plot.active }, { code: "A-01", method: "SOIL", active: true });
    await fails(() => plots.create({ code: "A-01", method: "HYDRO" }), 409);
    await fails(() => plots.create({ code: "B-01", method: "OTHER" }), 400, "method");
    const hydro = await plots.update(plot.id, { code: "HYDRO-A", method: "HYDRO", active: true });
    assert.equal(hydro.method, "HYDRO");
    const variety = await varieties.create({ cropName: "สลัด", varietyName: "ตัวอย่าง", harvestDays: 20 });
    await db.cycle.create({ data: { varietyId: variety.id, plotId: hydro.id, plannedOn: new Date("2026-12-21"), harvestDays: 20 } });
    await fails(() => plots.update(plot.id, { code: "HYDRO-A", method: "SOIL", active: true }), 409);
    await plots.update(plot.id, { code: "HYDRO-A", method: "HYDRO", active: false });
    assert.equal((await plots.list())[0].active, false);
    assert.equal(await db.cycle.count(), 1);
  } finally { await close(); }
});

const skuInput = (categoryId: string) => ({ sku: "COOKIE-01", name: "คุกกี้ตัวอย่าง", categoryId, baseUnit: "PIECE", priceThb: "15.123456", minStock: "2.125", imageUrl: "", active: true });

test("POS creates unique SKUs and exact decimal prices with zero stock balances", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const { categories, products } = posCatalog(db);
    const category = await categories.create({ name: " เบเกอรี่ " });
    await fails(() => categories.create({ name: "เบเกอรี่" }), 409);
    const input = skuInput(category.id);
    const product = await products.create(input);
    assert.equal(product.priceThb, "15.123456");
    assert.equal(product.minStock, "2.125");
    assert.equal(product.imageUrl, null);
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } })).quantity.toString(), "0");
    await fails(() => products.create(input), 409);
    assert.equal(await db.product.count(), 1);
    assert.equal(await db.stockBalance.count(), 1);
    for (const priceThb of ["-1", "1.1234567", "10000000000", "1e-3", 1.5]) {
      await fails(() => products.create({ ...input, sku: "OTHER", priceThb }), 400, "priceThb");
    }
    await fails(() => products.create({ ...input, minStock: "0.1234" }), 400, "minStock");
    await fails(() => products.create({ ...input, categoryId: randomUUID() }), 400, "categoryId");
    await fails(() => products.create({ ...input, baseUnit: "OTHER" }), 400, "baseUnit");
    await fails(() => products.create({ ...input, imageUrl: "javascript:alert(1)" }), 400, "imageUrl");
    await fails(() => products.create({ ...input, imageUrl: "https://user:password@example.test/a.png" }), 400, "imageUrl");
    const updated = await products.update(product.id, { ...input, sku: "COOKIE-02", baseUnit: "KG", priceThb: "0", imageUrl: "https://example.test/item.png" });
    assert.equal(updated.baseUnit, "KG");
    assert.equal(updated.priceThb, "0");
    assert.equal(updated.imageUrl, "https://example.test/item.png");
    await categories.update(category.id, { name: "ขนม", active: true });
    assert.equal((await products.list())[0].categoryName, "ขนม");
  } finally { await close(); }
});

test("POS category status and historical stock protect catalog consistency", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const { categories, products } = posCatalog(db);
    const category = await categories.create({ name: "เบเกอรี่" });
    const otherCategory = await categories.create({ name: "ทั่วไป" });
    const input = skuInput(category.id);
    const product = await products.create(input);
    await fails(() => categories.update(category.id, { name: category.name, active: false }), 409);
    const user = await db.user.create({ data: { email: "demo@example.test", displayName: "Demo" } });
    await db.stockMovement.create({ data: { productId: product.id, type: "RECEIPT", quantityDelta: "1", valueDelta: "6", sourceType: "RECEIPT", sourceId: randomUUID(), sourceLine: 0, requestId: randomUUID(), createdById: user.id } });
    await db.stockBalance.update({ where: { productId: product.id }, data: { quantity: "1", inventoryValue: "6", avgUnitCost: "6" } });
    await fails(() => products.update(product.id, { ...input, baseUnit: "BOX" }), 409);
    await products.update(product.id, { ...input, priceThb: "20", active: false });
    await categories.update(category.id, { name: category.name, active: false });
    await fails(() => products.update(product.id, { ...input, active: true }), 409, "categoryId");
    await fails(() => products.create({ ...input, sku: "OTHER", active: true }), 409, "categoryId");
    const updated = await products.update(product.id, { ...input, categoryId: otherCategory.id, priceThb: "20", active: true });
    assert.equal(updated.categoryId, otherCategory.id);
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } })).inventoryValue.toString(), "6");
    const olderProduct = await db.product.create({ data: { categoryId: otherCategory.id, sku: "LEGACY", name: "Legacy", priceThb: "1", baseUnit: "PACK" } });
    await products.update(olderProduct.id, { ...skuInput(otherCategory.id), sku: "LEGACY", baseUnit: "PACK" });
    assert.ok(await db.stockBalance.findUnique({ where: { productId: olderProduct.id } }));
  } finally { await close(); }
});

test("catalog HTTP handlers enforce authentication, same-origin JSON and return domain errors", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const origin = "https://farm.example.test";
    let user: { id: string } | null = null;
    let resourceReads = 0;
    const api = catalogHandlers({ getUser: async () => user, origin: () => origin, resource: () => { resourceReads++; return farmCatalog(db).varieties; } });
    const request = (body: unknown, method = "POST", headers: Record<string, string> = { Origin: origin, "Content-Type": "application/json" }) => new Request(`${origin}/api/varieties`, { method, headers, body: JSON.stringify(body) });
    const input = { cropName: "สลัด", varietyName: "ตัวอย่าง", harvestDays: 25 };
    assert.equal((await api.GET(new Request(`${origin}/api/varieties`))).status, 401);
    assert.equal((await api.POST(request(input))).status, 401);
    assert.equal(resourceReads, 0);
    user = { id: randomUUID() };
    assert.equal((await api.POST(request(input, "POST", { Origin: "https://outside.example.test", "Content-Type": "application/json" }))).status, 403);
    assert.equal((await api.POST(request(input, "POST", { Origin: origin, "Content-Type": "text/plain" }))).status, 415);
    const malformed = new Request(`${origin}/api/varieties`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: "{" });
    assert.equal((await api.POST(malformed)).status, 400);
    const invalid = await api.POST(request({ ...input, harvestDays: 0 }));
    assert.equal(invalid.status, 400);
    assert.ok((await invalid.json()).fields.harvestDays);
    const created = await api.POST(request(input));
    assert.equal(created.status, 201);
    assert.equal(created.headers.get("cache-control"), "private, no-store");
    const { id } = await created.json();
    assert.equal((await api.POST(request(input))).status, 409);
    const update = await api.PUT(request({ ...input, harvestDays: 35 }, "PUT"), { params: Promise.resolve({ id }) });
    assert.equal(update.status, 200);
    const response = await api.GET(new Request(`${origin}/api/varieties`));
    assert.equal(response.status, 200);
    assert.equal((await response.json())[0].harvestDays, 35);
    user = null;
    assert.equal((await api.PUT(request(input, "PUT"), { params: Promise.resolve({ id }) })).status, 401);
    assert.equal((await db.variety.findUniqueOrThrow({ where: { id } })).harvestDays, 35);
  } finally { await close(); }
});

test("POS catalog API returns exact monetary strings and rejects unauthenticated or cross-origin edits", async () => {
  const { db, close } = await embeddedPrisma();
  try {
    const origin = "https://pos.example.test";
    const resources = posCatalog(db);
    const category = await resources.categories.create({ name: "ตัวอย่าง" });
    let user: { id: string } | null = { id: randomUUID() };
    const api = catalogHandlers({ getUser: async () => user, origin: () => origin, resource: () => resources.products });
    const input = skuInput(category.id);
    const post = new Request(`${origin}/api/products`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const created = await api.POST(post);
    assert.equal(created.status, 201);
    const product = await created.json();
    assert.equal(product.priceThb, "15.123456");
    assert.equal(product.minStock, "2.125");
    const edit = (requestOrigin: string) => new Request(`${origin}/api/products/${product.id}`, { method: "PUT", headers: { Origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify({ ...input, priceThb: "20" }) });
    assert.equal((await api.PUT(edit("https://farm.example.test"), { params: Promise.resolve({ id: product.id }) })).status, 403);
    user = null;
    assert.equal((await api.PUT(edit(origin), { params: Promise.resolve({ id: product.id }) })).status, 401);
    user = { id: randomUUID() };
    const updated = await api.PUT(edit(origin), { params: Promise.resolve({ id: product.id }) });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).priceThb, "20");
    assert.equal((await db.stockBalance.findUniqueOrThrow({ where: { productId: product.id } })).quantity.toString(), "0");
  } finally { await close(); }
});
