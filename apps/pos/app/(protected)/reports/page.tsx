import { bangkokDate } from "@kindle-clover/shared/dates";
import { reportRangeSchema } from "@kindle-clover/validation";
import { requireUser } from "../../../auth";
import { finances } from "../../../finances";
import { money } from "../inventory/components";
import Link from "next/link";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireUser();
  const today = bangkokDate();
  const query = await searchParams;
  const parsed = reportRangeSchema.safeParse({ from: query.from ?? today.slice(0, 7) + "-01", to: query.to ?? today });
  const range = parsed.success ? parsed.data : { from: today, to: today };
  const report = await finances().report(range);
  const metrics = [["ยอดขายสุทธิ", report.netSales], ["ต้นทุนขาย", report.cogs], ["กำไรขั้นต้น", report.grossProfit],
    ["ค่าธรรมเนียม", report.fees], ["รายรับอื่น", report.income], ["รายจ่ายอื่น", report.expense], ["ผลต่างสต๊อก / ผลิตเสียทั้งหมด", report.stockLoss], ["กำไรจากรายการที่บันทึก", report.profit]];
  return <section><div className="page-heading"><h1>รายงาน POS</h1><a className="outline-button" href={`/api/reports/csv?from=${range.from}&to=${range.to}`} download>ส่งออก CSV</a></div>
    <form className="catalog-editor" method="get"><div className="editor-fields">
      <div className="editor-field"><label htmlFor="from">ตั้งแต่</label><input id="from" name="from" type="date" defaultValue={range.from} required /></div>
      <div className="editor-field"><label htmlFor="to">ถึง</label><input id="to" name="to" type="date" defaultValue={range.to} required /></div>
    </div><div className="editor-actions"><Link className="outline-button" href={`/reports?from=${today}&to=${today}`}>วันนี้</Link><Link className="outline-button" href="/reports">เดือนนี้</Link><button className="primary-button">ดูรายงาน</button></div></form>
    {!parsed.success && <p role="alert" className="catalog-error">ช่วงวันที่ไม่ถูกต้อง แสดงข้อมูลวันนี้</p>}
    <div className="menu-cards mt-4">{metrics.map(([label, value]) => <div className="menu-card" key={label}><div><h2>{label}</h2><strong className="menu-card-value tabular-nums">{money(value)}</strong></div></div>)}</div>
    <p className="mt-4">เวลาไทย · คืนเงินหักยอดขาย ต้นทุนขายและค่าธรรมเนียมในวันที่ยกเลิกบิล · รายงานเพื่อบริหารภายใน</p>
    <h2 className="mt-4">จำแนกตามหมวดหมู่สินค้าปัจจุบัน</h2><div className="catalog-list"><table className="catalog-table"><thead><tr><th>หมวดหมู่</th><th>ยอดขายสุทธิ</th><th>ต้นทุนขาย</th></tr></thead><tbody>{report.categories.map(row => <tr key={row.name}><td data-label="หมวดหมู่">{row.name}</td><td data-label="ยอดขายสุทธิ">{money(row.sales)}</td><td data-label="ต้นทุนขาย">{money(row.cogs)}</td></tr>)}</tbody></table></div>
    <h2 className="mt-4">จำแนกตามช่องทางขาย</h2><div className="catalog-list"><table className="catalog-table"><thead><tr><th>ช่องทาง</th><th>ยอดขายสุทธิ</th><th>ค่าธรรมเนียม</th></tr></thead><tbody>{report.channels.map(row => <tr key={row.name}><td data-label="ช่องทาง">{row.name}</td><td data-label="ยอดขายสุทธิ">{money(row.sales)}</td><td data-label="ค่าธรรมเนียม">{money(row.fees)}</td></tr>)}</tbody></table></div>
    <h2 className="mt-4">รายรับรายจ่ายอื่นตามหมวดหมู่</h2><div className="catalog-list">{report.cashCategories.length ? <table className="catalog-table"><thead><tr><th>หมวดหมู่</th><th>รายรับ</th><th>รายจ่าย</th></tr></thead><tbody>{report.cashCategories.map(row => <tr key={row.name}><td data-label="หมวดหมู่">{row.name}</td><td data-label="รายรับ">{money(row.income)}</td><td data-label="รายจ่าย">{money(row.expense)}</td></tr>)}</tbody></table> : <p className="catalog-empty">ไม่มีรายการในช่วงนี้</p>}</div>
  </section>;
}
