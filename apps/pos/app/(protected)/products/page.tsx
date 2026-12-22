import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { requireUser } from "../../../auth";
import { catalog } from "../../../catalog";

import { unitLabels } from "../../../inventory-labels";

const unitOptions = Object.entries(unitLabels).map(([value, label]) => ({ value, label }));

export default async function ProductsPage() {
  await requireUser();
  const resources = catalog();
  const [rows, categories] = await Promise.all([resources.products.list(), resources.categories.list()]);
  return <CatalogScreen title="สินค้า" addLabel="เพิ่มสินค้า" endpoint="/api/products" rows={rows}
    relatedLinks={[{ href: "/categories", label: "หมวดหมู่" }, { href: "/inventory", label: "คลังสินค้า" }]} unavailable={categories.length === 0 ? "กรุณาเพิ่มหมวดหมู่สินค้าก่อนสร้าง SKU" : undefined}
    defaults={{ sku: "", name: "", categoryId: categories.find(category => category.active)?.id ?? "", baseUnit: "PIECE", priceThb: "", minStock: "0", imageUrl: "", active: true }}
    fields={[
      { key: "sku", label: "SKU", type: "text", required: true, maxLength: 64 },
      { key: "name", label: "ชื่อสินค้า", type: "text", required: true, maxLength: 120 },
      { key: "categoryId", label: "หมวดหมู่", type: "select", required: true, options: categories.map(category => ({ value: category.id, label: category.name + (category.active ? "" : " (ปิดใช้งาน)") })) },
      { key: "baseUnit", label: "หน่วยฐาน", type: "select", required: true, options: unitOptions },
      { key: "priceThb", label: "ราคาขายต่อหน่วย (บาท)", type: "decimal", required: true, hint: "รองรับทศนิยมสูงสุด 6 ตำแหน่ง" },
      { key: "minStock", label: "จุดแจ้งเตือนสต๊อก", type: "decimal", required: true, hint: "จำนวนตามหน่วยฐาน ทศนิยมสูงสุด 3 ตำแหน่ง" },
      { key: "imageUrl", label: "URL รูปสินค้า", type: "url", maxLength: 2048, hint: "ไม่บังคับ ใช้ HTTPS" },
      { key: "active", label: "เปิดขาย", type: "checkbox" },
    ]}
    columns={[
      { key: "sku", label: "SKU" }, { key: "name", label: "ชื่อสินค้า" }, { key: "categoryName", label: "หมวดหมู่" },
      { key: "baseUnit", label: "หน่วย", values: unitLabels }, { key: "priceThb", label: "ราคา/หน่วย", type: "price" },
      { key: "minStock", label: "ขั้นต่ำ" }, { key: "imageUrl", label: "รูปสินค้า", type: "link" },
      { key: "active", label: "สถานะ", type: "status", values: { true: "เปิดขาย", false: "ปิดขาย" } },
    ]} />;
}
