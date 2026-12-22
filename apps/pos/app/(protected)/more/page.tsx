import { MenuCards } from "@kindle-clover/ui/shell";
import { requireUser } from "../../../auth";

export default async function MorePage() {
  await requireUser();
  return <MenuCards title="เพิ่มเติม" items={[
    { href: "/channels", title: "ช่องทางขาย", description: "จัดการค่าธรรมเนียม" },
    { href: "/categories", title: "หมวดหมู่สินค้า", description: "จัดการหมวดหมู่และสถานะการใช้งาน" },
  ]} />;
}
