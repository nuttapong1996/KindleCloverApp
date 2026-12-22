import Link from "next/link";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../auth";
import { inventory } from "../../../../inventory";
import { sourceLabels } from "../../../../inventory-labels";
import { InventoryLinks, InventoryPagination, money, paginationPage } from "../components";

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser();
  const result = await inventory().receipts(paginationPage((await searchParams).page));
  return <section><div className="page-heading"><h1>ใบรับสินค้า</h1></div><InventoryLinks current="receipts" />
    <div className="catalog-list">{!result.items.length ? <p className="catalog-empty">ไม่มีใบรับสินค้าในหน้านี้</p> : <table className="catalog-table">
      <thead><tr>{["เลขใบรับ", "วันที่รับ", "แหล่งที่มา", "มูลค่ารวม", "ผู้ทำรายการ"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{result.items.map(receipt => <tr key={receipt.id}><td data-label="เลขใบรับ"><Link href={`/inventory/receipts/${receipt.id}`} prefetch={false}>{receipt.receiptNo}</Link></td>
        <td data-label="วันที่รับ">{formatThaiDateTime(receipt.receivedAt)}</td><td data-label="แหล่งที่มา">{sourceLabels[receipt.source]}</td><td data-label="มูลค่ารวม" className="tabular-nums">{money(receipt.totalValue)}</td><td data-label="ผู้ทำรายการ">{receipt.createdBy}</td></tr>)}</tbody>
    </table>}</div><InventoryPagination path="/inventory/receipts" {...result} />
  </section>;
}
