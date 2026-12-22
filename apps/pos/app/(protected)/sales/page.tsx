import Link from "next/link";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../auth";
import { sales } from "../../../sales";
export default async function SalesHistory({ searchParams }: { searchParams: Promise<{ page?: string; from?: string; to?: string; status?: string; query?: string }> }) {
  await requireUser();
  const params = await searchParams;
  const result = await sales().history(params).catch(error => { if (error instanceof CatalogError) return null; throw error; });
  const link = (page: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value && key !== "page") query.set(key, value);
    query.set("page", String(page));
    return `/sales?${query}`;
  };
  return <section className="catalog-screen"><div className="page-heading"><h1>ประวัติการขาย</h1><Link className="primary-button" href="/sales/new">ขายสินค้า</Link></div>
    <form className="catalog-editor" method="get" action="/sales"><div className="editor-fields">
      <div className="editor-field"><label htmlFor="query">ค้นเลขบิลหรือสินค้า</label><input id="query" name="query" defaultValue={params.query ?? ""} maxLength={120} /></div>
      <div className="editor-field"><label htmlFor="from">ตั้งแต่วันที่</label><input type="date" id="from" name="from" defaultValue={params.from ?? ""} /></div>
      <div className="editor-field"><label htmlFor="to">ถึงวันที่</label><input type="date" id="to" name="to" defaultValue={params.to ?? ""} /></div>
      <div className="editor-field"><label htmlFor="status">สถานะ</label><select id="status" name="status" defaultValue={params.status ?? ""}><option value="">ทั้งหมด</option><option value="PAID">ชำระแล้ว</option><option value="VOIDED">ยกเลิกแล้ว</option></select></div>
    </div><div className="editor-actions"><Link href="/sales" className="outline-button">ล้างตัวกรอง</Link><button className="primary-button" type="submit">ค้นหา</button></div></form>
    {!result ? <p className="catalog-error" role="alert">กรุณาตรวจสอบตัวกรอง</p> : <div className="catalog-list">
      <p className="p-4">{result.total} บิล</p>
      <table className="catalog-table"><thead><tr><th>เลขบิล</th><th>วันที่</th><th>ช่องทาง</th><th>ยอด</th><th>สถานะ</th></tr></thead><tbody>{result.items.map(bill => <tr key={bill.id}><td data-label="เลขบิล"><Link prefetch={false} href={`/sales/${bill.id}`}>{bill.billNo}</Link></td><td data-label="วันที่">{formatThaiDateTime(bill.soldAt)}</td><td data-label="ช่องทาง">{bill.channel}</td><td data-label="ยอด">฿{bill.total}</td><td data-label="สถานะ">{bill.status === "PAID" ? "ชำระแล้ว" : "ยกเลิกแล้ว"}</td></tr>)}</tbody></table>
      <div className="flex justify-between p-4 gap-2">{result.page > 1 && <Link className="outline-button" href={link(result.page - 1)}>ก่อนหน้า</Link>}<span>หน้า {result.page}</span>{result.page * result.pageSize < result.total && <Link className="outline-button" href={link(result.page + 1)}>ถัดไป</Link>}</div>
    </div>}
  </section>;
}
