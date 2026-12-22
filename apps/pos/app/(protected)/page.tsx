import { MenuCards } from "@kindle-clover/ui/shell";
import { bangkokDate } from "@kindle-clover/shared/dates";
import { requireUser } from "../../auth";
import { inventory } from "../../inventory";
import { finances } from "../../finances";
import { money } from "./inventory/components";

export default async function Home() {
  await requireUser();
  const today = bangkokDate();
  const [report, balances] = await Promise.all([finances().report({ from: today, to: today }), inventory().balances()]);
  return <MenuCards title="หน้าหลัก" items={[
    { href: "/sales/new", title: "ขายสินค้า", description: "เปิดบิลใหม่" },
    { href: `/reports?from=${today}&to=${today}`, title: "ยอดขายสุทธิวันนี้", description: money(report.netSales) },
    { href: "/reports", title: "กำไรวันนี้", description: money(report.profit) },
    { href: "/inventory", title: "คลังสินค้า", description: "SKU ที่ใกล้หมด", value: balances.filter(product => product.lowStock).length },
    { href: "/finances", title: "รายรับ / รายจ่ายวันนี้", description: `${money(report.income)} / ${money(report.expense)}` },
  ]} />;
}
