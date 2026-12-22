import { MenuCards } from "@kindle-clover/ui/shell";
import { requireUser } from "../../auth";
import { catalog } from "../../catalog";
import { cycles } from "../../cycles";

export default async function Home() {
  await requireUser();
  const resources = catalog();
  const [varieties, plots, plantingCycles] = await Promise.all([resources.varieties.list(), resources.plots.list(), cycles().list()]);
  return <MenuCards title="หน้าหลัก" items={[
    { href: "/cycles", title: "รอบปลูก", description: "รอบที่ยังไม่ปิด", value: plantingCycles.filter(cycle => !cycle.closedOn).length },
    { href: "/varieties", title: "ชนิดผักและสายพันธุ์", description: "จำนวนสายพันธุ์ในระบบ", value: varieties.length },
    { href: "/plots", title: "พื้นที่ปลูก", description: "แปลงที่เปิดใช้งาน", value: plots.filter(plot => plot.active).length },
  ]} />;
}
