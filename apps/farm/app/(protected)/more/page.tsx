import { MenuCards } from "@kindle-clover/ui/shell";
import { requireUser } from "../../../auth";

export default async function MorePage() {
  await requireUser();
  return <MenuCards title="เพิ่มเติม" items={[
    { href: "/reports", title: "รายงาน", description: "ผลผลิตและต้นทุน" },
    { href: "/activities", title: "กิจกรรม", description: "รดน้ำ ปุ๋ย และ pH/EC" },
    { href: "/costs", title: "ต้นทุนรอบปลูก", description: "บันทึกค่าใช้จ่ายตามรอบ" },
    { href: "/varieties", title: "ชนิดผักและสายพันธุ์", description: "กำหนดชื่อพืช สายพันธุ์ และอายุเก็บเกี่ยว" },
    { href: "/plots", title: "พื้นที่ปลูก", description: "จัดการแปลงดินและรางไฮโดรโปนิกส์" },
  ]} />;
}
