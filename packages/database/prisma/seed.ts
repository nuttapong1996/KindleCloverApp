import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { createDatabaseClient } from "../src/index.ts";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

if (process.env.NODE_ENV === "production" || process.env.DEMO_SEED !== "true") {
  throw new Error("Demo seed requires DEMO_SEED=true in a development environment");
}

const db = createDatabaseClient(process.env.DATABASE_URL ?? "");
try {
  await db.$transaction(async (tx) => {
    for (const user of [
      { email: "owner@example.test", displayName: "ผู้ใช้ตัวอย่าง 1", role: "OWNER" as const },
      { email: "member@example.test", displayName: "ผู้ใช้ตัวอย่าง 2", role: "MEMBER" as const },
    ]) {
      await tx.user.upsert({ where: { email: user.email }, create: { ...user, active: false }, update: {} });
    }
    await tx.variety.upsert({
      where: { cropName_varietyName: { cropName: "ผักสลัด", varietyName: "กรีนโอ๊คตัวอย่าง" } },
      create: { cropName: "ผักสลัด", varietyName: "กรีนโอ๊คตัวอย่าง", harvestDays: 25 },
      update: {},
    });
    await tx.plot.upsert({ where: { code: "DEMO-SOIL" }, create: { code: "DEMO-SOIL", method: "SOIL" }, update: {} });
    await tx.plot.upsert({ where: { code: "DEMO-HYDRO" }, create: { code: "DEMO-HYDRO", method: "HYDRO" }, update: {} });
    const category = await tx.category.upsert({ where: { name: "เบเกอรี่ตัวอย่าง" }, create: { name: "เบเกอรี่ตัวอย่าง" }, update: {} });
    const product = await tx.product.upsert({
      where: { sku: "DEMO-COOKIE" },
      create: { sku: "DEMO-COOKIE", name: "คุกกี้ตัวอย่าง", categoryId: category.id, baseUnit: "PIECE", priceThb: "15" },
      update: {},
    });
    await tx.stockBalance.upsert({ where: { productId: product.id }, create: { productId: product.id }, update: {} });
    await tx.salesChannel.upsert({ where: { name: "หน้าร้านตัวอย่าง" }, create: { name: "หน้าร้านตัวอย่าง" }, update: {} });
  });
} finally {
  await db.$disconnect();
}
