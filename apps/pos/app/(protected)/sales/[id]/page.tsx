import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../auth";
import { VoidForm } from "./void-form";
import { sales } from "../../../../sales";
export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const bill = await sales().bill((await params).id).catch(error => { if (error instanceof CatalogError) notFound(); throw error; });
  return <section className="catalog-screen"><div className="page-heading"><h1>บิลขาย</h1><div className="heading-actions"><Link href="/sales" className="outline-button">ประวัติ</Link><Link href="/sales/new" className="primary-button">ขายรายการใหม่</Link></div></div>
    <div className="catalog-editor"><h2>{bill.status === "PAID" ? "ชำระแล้ว" : "ยกเลิกแล้ว"}</h2><p>{bill.billNo}</p><p>{formatThaiDateTime(bill.soldAt)} · {bill.channel} · {bill.createdBy}</p>
      <table className="catalog-table"><thead><tr><th>สินค้า</th><th>จำนวน</th><th>ราคา</th><th>ส่วนลด</th><th>ยอด</th></tr></thead><tbody>{bill.items.map(item => <tr key={item.id}><td data-label="สินค้า">{item.name}</td><td data-label="จำนวน">{item.quantity}</td><td data-label="ราคา">{item.unitPrice}</td><td data-label="ส่วนลด">{item.lineDiscount}</td><td data-label="ยอด">{item.lineTotal}</td></tr>)}</tbody></table>
      <p>ยอดสินค้า ฿{bill.subtotal} · ส่วนลด ฿{bill.discount}</p><h2>ยอดสุทธิ ฿{bill.total}</h2><p>ชำระ {bill.payment?.method === "CASH" ? "เงินสด" : "เงินโอน"} ฿{bill.payment?.amount}</p>{bill.payment && bill.payment.tenderedAmount !== null && <p>รับเงิน ฿{bill.payment?.tenderedAmount} · เงินทอน ฿{bill.payment?.changeAmount}</p>}
      {bill.void && <div className="catalog-message"><p>คืนเงิน ฿{bill.void.refundAmount}</p><p>เหตุผล {bill.void.reason}</p><p>ยกเลิกโดย {bill.void.createdBy} · {formatThaiDateTime(bill.void.voidedAt)}</p></div>}
    </div>{bill.status === "PAID" && bill.payment && <VoidForm id={bill.id} total={bill.total} />}</section>;
}
