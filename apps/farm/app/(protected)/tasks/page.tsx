import Link from "next/link";
import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { bangkokDate, bangkokDateTimeLocal, dateOnly } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../auth";
import { cycles } from "../../../cycles";
import { tasks } from "../../../tasks";

const weekdays = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
function monthValue(value: string | undefined, today: string) {
  if (value && /^\d{4}-\d{2}$/.test(value)) {
    try { const year = dateOnly(`${value}-01`).getUTCFullYear(); if (year > 1 && year < 9999) return value; } catch { /* use current month */ }
  }
  return today.slice(0, 7);
}
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ month?: string; day?: string }> }) {
  await requireUser();
  const query = await searchParams;
  const today = bangkokDate();
  const month = monthValue(query.month, today);
  const first = dateOnly(`${month}-01`);
  const previous = new Date(first); previous.setUTCMonth(previous.getUTCMonth() - 1);
  const next = new Date(first); next.setUTCMonth(next.getUTCMonth() + 1);
  const days = new Date(next.getTime() - 86_400_000).getUTCDate();
  const selected = query.day && query.day.startsWith(month + "-") && /^\d{4}-\d{2}-\d{2}$/.test(query.day) && Number(query.day.slice(-2)) >= 1 && Number(query.day.slice(-2)) <= days ? query.day : null;
  const [rows, rounds, users] = await Promise.all([tasks().list(month), cycles().list(), tasks().assignees()]);
  const visible = selected ? rows.filter(row => row.dueLocal.startsWith(selected)) : rows;
  const monthLink = (date: Date) => `/tasks?month=${date.toISOString().slice(0, 7)}`;
  const monthName = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  return <>
    <section className="catalog-editor mb-6"><div className="flex items-center justify-between gap-2"><Link className="outline-button" href={monthLink(previous)}>ก่อนหน้า</Link><h1>{monthName}</h1><Link className="outline-button" href={monthLink(next)}>ถัดไป</Link></div>
      <div className="grid grid-cols-7 gap-1 text-center mt-4">{weekdays.map(day => <div key={day} className="text-sm">{day}</div>)}
        {Array.from({ length: first.getUTCDay() }, (_, i) => <div key={`blank-${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, "0")}`;
          const due = rows.filter(row => row.dueLocal.startsWith(day) && !row.done).length;
          return <Link key={day} href={`/tasks?month=${month}&day=${day}`} aria-current={selected === day ? "date" : undefined} className={`border rounded-lg min-h-12 flex flex-col items-center justify-center ${selected === day ? "border-current font-bold" : ""} ${day === today ? "bg-emerald-100 text-emerald-900" : ""}`}><span>{i + 1}</span>{due > 0 && <small>{due} งาน</small>}</Link>;
        })}
      </div>
      <div className="flex gap-2 mt-3"><Link href={`/tasks?month=${month}`} className="outline-button">งานทั้งเดือน</Link><Link href={`/tasks?month=${today.slice(0, 7)}&day=${today}`} className="outline-button">วันนี้</Link></div>
    </section>
    <CatalogScreen key={selected ?? month} title={selected ? `งานวันที่ ${selected}` : "งานประจำเดือน"} addLabel="เพิ่มงาน" endpoint="/api/tasks" rows={visible} idempotentCreate readOnlyField="done"
      defaults={{ title: "", cycleId: "", assigneeId: "", dueLocal: selected ? `${selected}T09:00` : month === today.slice(0, 7) ? bangkokDateTimeLocal() : `${month}-01T09:00`, done: false }}
      fields={[
        { key: "title", label: "ชื่องาน", type: "text", required: true, maxLength: 250 },
        { key: "cycleId", label: "รอบปลูก", type: "select", options: [{ value: "", label: "งานทั่วไป" }, ...rounds.map(r => ({ value: r.id, label: `${r.plotCode} · ${r.varietyLabel} · ${r.plannedOn}` }))] },
        { key: "assigneeId", label: "ผู้รับผิดชอบ", type: "select", options: [{ value: "", label: "ยังไม่ระบุ" }, ...users.map(user => ({ value: user.id, label: user.displayName + (user.active ? "" : " (ปิดบัญชี)") }))] },
        { key: "dueLocal", label: "วันและเวลาครบกำหนด (เวลาไทย)", type: "datetime", required: true },
        { key: "done", label: "ทำเสร็จแล้ว", type: "checkbox" },
      ]}
      columns={[{ key: "title", label: "งาน" }, { key: "cycleLabel", label: "รอบปลูก" }, { key: "assignee", label: "ผู้รับผิดชอบ" }, { key: "dueAt", label: "ครบกำหนด", type: "datetime" }, { key: "done", label: "สถานะ", values: { true: "เสร็จแล้ว", false: "รอดำเนินการ" } }]} />
  </>;
}
