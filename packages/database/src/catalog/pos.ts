import { catalogIdSchema, categorySchema, productSchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import type { Prisma, PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "./common.ts";

const categorySelect = { id: true, name: true, active: true } as const;
const productSelect = {
  id: true, sku: true, name: true, categoryId: true, baseUnit: true, priceThb: true,
  minStock: true, imageUrl: true, active: true, category: { select: { name: true, active: true } },
} as const;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;
function productDto(row: ProductRow) {
  const { category, priceThb, minStock, ...product } = row;
  return { ...product, categoryName: category.name, categoryActive: category.active, priceThb: priceThb.toString(), minStock: minStock.toString() };
}

async function lockCategory(tx: Prisma.TransactionClient, categoryId: string, active: boolean) {
  const [category] = await tx.$queryRaw<{ active: boolean }[]>`SELECT active FROM pos.categories WHERE id = ${categoryId}::uuid FOR UPDATE`;
  if (!category) throw new CatalogError(400, "ไม่พบหมวดหมู่สินค้า", { categoryId: "เลือกหมวดหมู่ที่มีอยู่" });
  if (active && !category.active) throw new CatalogError(409, "สินค้าเปิดขายต้องอยู่ในหมวดหมู่ที่เปิดใช้งาน", { categoryId: "เลือกหมวดหมู่ที่เปิดใช้งาน" });
}

export function posCatalog(db: PrismaClient) {
  return {
    categories: {
      list: () => db.category.findMany({ select: categorySelect, orderBy: [{ active: "desc" }, { name: "asc" }] }),
      create(input: unknown) {
        const data = parseCatalogInput(categorySchema, input);
        return catalogWrite(() => db.category.create({ data, select: categorySelect }), "ชื่อหมวดหมู่นี้มีอยู่แล้ว");
      },
      update(id: string, input: unknown) {
        const categoryId = parseCatalogInput(catalogIdSchema, id);
        const data = parseCatalogInput(categorySchema, input);
        return catalogWrite(() => db.$transaction(async tx => {
          const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM pos.categories WHERE id = ${categoryId}::uuid FOR UPDATE`;
          if (!rows.length) throw new CatalogError(404, "ไม่พบหมวดหมู่สินค้า");
          if (!data.active && await tx.product.count({ where: { categoryId, active: true } }) > 0) {
            throw new CatalogError(409, "ยังมีสินค้าที่เปิดขายในหมวดหมู่นี้ กรุณาปิดขายหรือย้ายหมวดหมู่ก่อน");
          }
          return tx.category.update({ where: { id: categoryId }, data, select: categorySelect });
        }), "ชื่อหมวดหมู่นี้มีอยู่แล้ว");
      },
    },
    products: {
      async list() {
        const products = await db.product.findMany({ select: productSelect, orderBy: [{ active: "desc" }, { name: "asc" }, { sku: "asc" }] });
        return products.map(productDto);
      },
      create(input: unknown) {
        const data = parseCatalogInput(productSchema, input);
        return catalogWrite(() => db.$transaction(async tx => {
          await lockCategory(tx, data.categoryId, data.active);
          const product = await tx.product.create({ data: { ...data, balance: { create: {} } }, select: productSelect });
          return productDto(product);
        }), "SKU นี้มีอยู่แล้ว");
      },
      update(id: string, input: unknown) {
        const productId = parseCatalogInput(catalogIdSchema, id);
        const data = parseCatalogInput(productSchema, input);
        return catalogWrite(() => db.$transaction(async tx => {
          await lockCategory(tx, data.categoryId, data.active);
          // Inventory and checkout will also lock this balance before changing stock.
          await tx.$queryRaw`SELECT id FROM pos.stock_balances WHERE product_id = ${productId}::uuid FOR UPDATE`;
          await tx.$queryRaw`SELECT id FROM pos.products WHERE id = ${productId}::uuid FOR UPDATE`;
          const product = await tx.product.findUnique({ where: { id: productId }, include: { balance: true } });
          if (!product) throw new CatalogError(404, "ไม่พบสินค้า");
          if (product.baseUnit !== data.baseUnit || !product.balance) {
            const history = await tx.stockMovement.count({ where: { productId } }) +
              await tx.receiptItem.count({ where: { productId } }) + await tx.saleItem.count({ where: { productId } });
            if (history > 0 || product.balance?.quantity.gt(0) || product.balance?.inventoryValue.gt(0)) {
              throw new CatalogError(409, product.balance ? "สินค้าที่มีสต๊อกหรือประวัติธุรกรรมไม่สามารถเปลี่ยนหน่วยฐานได้" : "สินค้ามีประวัติแต่ไม่มีข้อมูลยอดคงเหลือ กรุณาตรวจสอบข้อมูลสต๊อก");
            }
            if (!product.balance) await tx.stockBalance.upsert({ where: { productId }, create: { productId }, update: {} });
          }
          return productDto(await tx.product.update({ where: { id: productId }, data, select: productSelect }));
        }), "SKU นี้มีอยู่แล้ว");
      },
    },
  };
}

export type ProductCatalogItem = ReturnType<typeof productDto>;
