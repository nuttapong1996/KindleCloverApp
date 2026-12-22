import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { requireUser } from "../../../auth";
import { catalog } from "../../../catalog";

export default async function CategoriesPage() {
  await requireUser();
  const rows = await catalog().categories.list();
  return <CatalogScreen title="หมวดหมู่สินค้า" addLabel="เพิ่มหมวดหมู่" endpoint="/api/categories" rows={rows}
    relatedLinks={[{ href: "/products", label: "รายการสินค้า" }]}
    defaults={{ name: "", active: true }}
    fields={[
      { key: "name", label: "ชื่อหมวดหมู่", type: "text", required: true, maxLength: 120 },
      { key: "active", label: "เปิดใช้งาน", type: "checkbox" },
    ]}
    columns={[
      { key: "name", label: "หมวดหมู่" }, { key: "active", label: "สถานะ", type: "status", values: { true: "เปิดใช้งาน", false: "ปิดใช้งาน" } },
    ]} />;
}
