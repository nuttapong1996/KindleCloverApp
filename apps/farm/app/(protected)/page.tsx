import { Prisma } from "@kindle-clover/database";
import { formatDecimal } from "@kindle-clover/shared";
import { MenuCards } from "@kindle-clover/ui/shell";
import { addCalendarDays, bangkokDate } from "@kindle-clover/shared/dates";
import { requireUser } from "../../auth";
import { cycles } from "../../cycles";
import { tasks } from "../../tasks";
import { harvests } from "../../harvests";

export default async function Home() {
  await requireUser();
  const today = bangkokDate();
  const [plantingCycles, taskList, summaries] = await Promise.all([cycles().list(), tasks().list(), harvests().summary()]);
  const due = taskList.filter(task => !task.done && task.dueLocal.slice(0, 10) <= today);
  const nearHarvest = plantingCycles.filter(cycle => !cycle.closedOn && cycle.sownOn && cycle.expectedHarvestOn && cycle.expectedHarvestOn <= addCalendarDays(today, 7));
  const totals = summaries.reduce((sum, row) => ({
    cost: sum.cost.plus(row.totalCost), usable: sum.usable.plus(row.usableKg), lost: sum.lost.plus(row.lostKg),
  }), { cost: new Prisma.Decimal(0), usable: new Prisma.Decimal(0), lost: new Prisma.Decimal(0) });
  return <><MenuCards title="หน้าหลัก" items={[
    { href: "/tasks", title: "งานวันนี้และงานค้าง", description: "งานที่ยังไม่เสร็จ", value: due.length },
    { href: "/cycles", title: "ใกล้เก็บเกี่ยว", description: "ถึงกำหนดหรือภายใน 7 วัน", value: nearHarvest.length },
    { href: "/reports", title: "ผลผลิตและต้นทุน", description: `ใช้ได้ ${formatDecimal(totals.usable.toFixed())} kg · เสีย ${formatDecimal(totals.lost.toFixed())} kg · ต้นทุน ฿${formatDecimal(totals.cost.toFixed(2), 2)}` },
  ]} />
    <section className="mt-4"><h2>งานที่ต้องทำ</h2><div className="catalog-list">{due.length ? <ul className="p-4">{due.map(task => <li key={task.id}>{task.title} · {task.dueLocal.replace("T", " ")} · {task.assignee ?? "ยังไม่ระบุ"}</li>)}</ul> : <p className="catalog-empty">ไม่มีงานค้าง</p>}</div></section>
    <section className="mt-4"><h2>รอบใกล้เก็บเกี่ยว</h2><div className="catalog-list">{nearHarvest.length ? <ul className="p-4">{nearHarvest.map(cycle => <li key={cycle.id}>{cycle.plotCode} · {cycle.varietyLabel} · {cycle.expectedHarvestOn}</li>)}</ul> : <p className="catalog-empty">ไม่มีรอบใกล้เก็บเกี่ยว</p>}</div></section>
  </>;
}
