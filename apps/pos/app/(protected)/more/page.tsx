import { MenuCards } from "@kindle-clover/ui/shell";
import { requireUser } from "../../../auth";

export default async function MorePage() {
  await requireUser();
  return <MenuCards title="เพิ่มเติม" items={[
    { href: "/bakery", title: "เบเกอรี่และการผลิต", description: "สูตร ต้นทุน ผลิตและบรรจุสินค้า" },
    { href: "/finances", title: "รายรับรายจ่าย", description: "บันทึกรายการอื่น" },
    { href: "/reports", title: "รายงาน", description: "สรุปยอดขายและกำไร" },
    { href: "/channels", title: "ช่องทางขาย", description: "จัดการค่าธรรมเนียม" },
    { href: "/categories", title: "หมวดหมู่สินค้า", description: "จัดการหมวดหมู่และสถานะการใช้งาน" },
  ]} />;
}
