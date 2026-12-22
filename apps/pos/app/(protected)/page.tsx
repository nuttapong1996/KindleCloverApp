import { MenuCards } from "@kindle-clover/ui/shell";
import { requireUser } from "../../auth";
import { catalog } from "../../catalog";
import { inventory } from "../../inventory";

export default async function Home() {
  await requireUser();
  const resources = catalog();
  const [products, categories, balances] = await Promise.all([resources.products.list(), resources.categories.list(), inventory().balances()]);
  return <MenuCards title="หน้าหลัก" items={[
    { href: "/inventory", title: "คลังสินค้า", description: "SKU ที่ใกล้หมด", value: balances.filter(product => product.lowStock).length },
    { href: "/products", title: "สินค้า", description: "สินค้าที่เปิดขาย", value: products.filter(product => product.active).length },
    { href: "/categories", title: "หมวดหมู่", description: "หมวดหมู่ที่เปิดใช้งาน", value: categories.filter(category => category.active).length },
  ]} />;
}
