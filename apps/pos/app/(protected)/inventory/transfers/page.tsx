import Link from "next/link";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../auth";
import { inventory } from "../../../../inventory";
import { transfers } from "../../../../transfers";
import { InventoryLinks, InventoryPagination, paginationPage, quantity } from "../components";
import { TransferForm } from "./transfer-form";
import { RetryTransfer } from "./retry-transfer";

const statusLabels = { PENDING: "รอดำเนินการ", COMPLETED: "สำเร็จ", FAILED: "ไม่สำเร็จ" };

export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser();
  const page = paginationPage((await searchParams).page);
  const [sources, products, history] = await Promise.all([transfers().sources(), inventory().balances(), transfers().history(page)]);
  return <section>
    <div className="page-heading"><div><h1>โอนผลผลิตจากฟาร์ม</h1><p>รับผลผลิตจากรอบปิดเข้าคลังตามต้นทุนจริง เมื่อโอนแล้วต้นทุนรอบปลูกจะถูกสรุปถาวร</p></div></div>
    <InventoryLinks current="transfers" />
    <TransferForm sources={sources.filter(row => Number(row.remainingKg) > 0)} products={products.filter(row => row.active && row.baseUnit === "KG")} />
    <h2>ประวัติการโอน</h2>
    <div className="catalog-list"><table className="catalog-table"><thead><tr>{["วันเวลา", "รอบปลูก", "สินค้า", "น้ำหนัก (kg)", "บาท/kg", "สถานะ", "ใบรับสินค้า"].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{history.items.map(row => <tr key={row.requestId}>
        <td data-label="วันเวลา">{formatThaiDateTime(row.createdAt)}</td>
        <td data-label="รอบปลูก">{sources.find(source => source.id === row.cycleId)?.label ?? row.cycleId}</td>
        <td data-label="สินค้า">{products.find(product => product.id === row.productId)?.sku ?? row.productId}</td>
        <td data-label="น้ำหนัก">{quantity(row.quantityKg)}</td><td data-label="ต้นทุน">{row.expectedUnitCost}</td>
        <td data-label="สถานะ">{statusLabels[row.status]}{row.error && <p>{row.error}</p>}</td>
        <td data-label="ใบรับสินค้า">{row.receiptId ? <Link href={`/inventory/receipts/${row.receiptId}`}>ดูใบรับสินค้า</Link> : row.status === "PENDING" ? <RetryTransfer payload={{ requestId: row.requestId, cycleId: row.cycleId, productId: row.productId, quantityKg: row.quantityKg, expectedUnitCost: row.expectedUnitCost }} /> : "—"}</td>
      </tr>)}</tbody></table>{!history.items.length && <p className="catalog-empty">ยังไม่มีรายการโอน</p>}</div>
    <InventoryPagination path="/inventory/transfers" {...history} />
  </section>;
}
