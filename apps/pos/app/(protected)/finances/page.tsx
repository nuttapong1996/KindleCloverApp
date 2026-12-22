import { bangkokDate, formatThaiDate } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../auth";
import { finances } from "../../../finances";
import { money } from "../inventory/components";
import { CashForm } from "./cash-form";
export default async function FinancesPage() {
  await requireUser();
  const items = await finances().list();
  return <section><div className="page-heading"><div><h1>รายรับรายจ่ายอื่น</h1><p>บันทึกรายการนอกเหนือจากยอดขาย การคืนเงิน ค่าธรรมเนียม และต้นทุนที่รวมในสต๊อกแล้ว</p></div></div>
    <CashForm today={bangkokDate()} />
    <div className="catalog-list mt-4">{items.length ? <table className="catalog-table"><thead><tr>{["วันที่", "ประเภท", "หมวดหมู่", "จำนวนเงิน", "หมายเหตุ", "ผู้บันทึก"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>
      {items.map(row => <tr key={row.id}><td data-label="วันที่">{formatThaiDate(row.onDate)}</td><td data-label="ประเภท">{row.direction === "INCOME" ? "รายรับ" : "รายจ่าย"}{row.sourceType ? " (เชื่อมรายการ)" : ""}</td><td data-label="หมวดหมู่">{row.category}</td><td data-label="จำนวนเงิน">{money(row.amount)}</td><td data-label="หมายเหตุ">{row.note ?? "—"}</td><td data-label="ผู้บันทึก">{row.createdBy}</td></tr>)}
    </tbody></table> : <p className="catalog-empty">ยังไม่มีรายการ</p>}</div>
  </section>;
}
