import { bangkokDate, formatThaiDate } from "@kindle-clover/shared/dates";
import { formatDecimal } from "@kindle-clover/shared";
import { reportRangeSchema } from "@kindle-clover/validation";
import { requireUser } from "../../../auth";
import { harvests } from "../../../harvests";
import Link from "next/link";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireUser();
  const query = await searchParams;
  const today = bangkokDate();
  const parsed = reportRangeSchema.safeParse({ from: query.from ?? today.slice(0, 7) + "-01", to: query.to ?? today });
  const range = parsed.success ? parsed.data : { from: today, to: today };
  const filtered = Boolean(query.from || query.to) && parsed.success;
  const rows = await harvests().summary(filtered ? range : undefined);
  return <section><div className="page-heading"><h1>รายงานผลผลิตและต้นทุน</h1><a className="outline-button" href={filtered ? `/api/reports/csv?from=${range.from}&to=${range.to}` : "/api/reports/csv"} download>ส่งออก CSV</a></div>
    <form className="catalog-editor" method="get"><div className="editor-fields">
      <div className="editor-field"><label htmlFor="from">ตั้งแต่</label><input id="from" name="from" type="date" required defaultValue={range.from} /></div>
      <div className="editor-field"><label htmlFor="to">ถึง</label><input id="to" name="to" type="date" required defaultValue={range.to} /></div>
    </div><div className="editor-actions"><Link className="outline-button" href="/reports">ทุกช่วงเวลา</Link><button className="primary-button">กรองช่วงเวลา</button></div></form>
    {!parsed.success && <p role="alert" className="catalog-error">ช่วงวันที่ไม่ถูกต้อง</p>}
    <p className="mt-4">{filtered ? "ผลผลิตและต้นทุนเฉพาะช่วงวันที่เลือก (ต้นทุนต่อ kg ของช่วงเวลา)" : "ผลผลิตและต้นทุนสะสมตลอดรอบ (ก่อนปิดรอบเป็นค่าชั่วคราว)"}</p>
    <div className="catalog-list">{rows.length ? <table className="catalog-table"><thead><tr>{["รอบปลูก", "ปิดรอบ", "ผลผลิตใช้ได้ (kg)", "เสีย (kg)", "ต้นทุน (บาท)", "ต้นทุน/kg (บาท)"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>
      {rows.map(row => <tr key={row.id}><td data-label="รอบปลูก">{row.label}</td><td data-label="ปิดรอบ">{row.closedOn ? formatThaiDate(row.closedOn) : "ยังเปิด"}</td><td data-label="ผลผลิตใช้ได้">{formatDecimal(row.usableKg)}</td><td data-label="เสีย">{formatDecimal(row.lostKg)}</td><td data-label="ต้นทุน">{formatDecimal(row.totalCost, 2)}</td><td data-label="ต้นทุน/kg">{row.costPerKg === null ? "—" : formatDecimal(row.costPerKg, 2)}</td></tr>)}
    </tbody></table> : <p className="catalog-empty">ยังไม่มีรอบปลูก</p>}</div>
  </section>;
}
