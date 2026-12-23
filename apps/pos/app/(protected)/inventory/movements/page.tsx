import Link from "next/link";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../auth";
import { inventory } from "../../../../inventory";
import { movementLabels, unitLabels } from "../../../../inventory-labels";
import { InventoryLinks, InventoryPagination, money, quantity, paginationPage } from "../components";

export default async function MovementsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser();
  const result = await inventory().movements(paginationPage((await searchParams).page));
  return <section><div className="page-heading"><h1>ประวัติสต๊อก</h1></div><InventoryLinks current="movements" />
    <div className="catalog-list">{!result.items.length ? <p className="catalog-empty">ไม่มีประวัติสต๊อกในหน้านี้</p> : <table className="catalog-table">
      <thead><tr>{["เวลา", "SKU · สินค้า", "รายการ", "จำนวนเปลี่ยนแปลง", "มูลค่าเปลี่ยนแปลง", "ผู้ทำรายการ", "หลักฐาน"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{result.items.map(item => <tr key={item.id}><td data-label="เวลา">{formatThaiDateTime(item.createdAt)}</td><td data-label="SKU · สินค้า">{item.sku} · {item.name}</td><td data-label="รายการ">{movementLabels[item.type]}</td>
        <td data-label="จำนวนเปลี่ยนแปลง">{quantity(item.quantityDelta)} {unitLabels[item.baseUnit]}</td><td data-label="มูลค่าเปลี่ยนแปลง">{money(item.valueDelta)}</td><td data-label="ผู้ทำรายการ">{item.createdBy}</td>
        <td data-label="หลักฐาน">{item.sourceType === "RECEIPT" ? <Link prefetch={false} href={`/inventory/receipts/${item.sourceId}`}>ดูใบรับสินค้า</Link> : item.sourceType === "PRODUCTION" ? <Link prefetch={false} href={`/bakery/production/${item.sourceId}`}>ดูรอบผลิต</Link> : item.reason ?? item.sourceType}</td></tr>)}</tbody>
    </table>}</div><InventoryPagination path="/inventory/movements" {...result} />
  </section>;
}
