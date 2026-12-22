import { notFound } from "next/navigation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../../auth";
import { inventory } from "../../../../../inventory";
import { sourceLabels, unitLabels } from "../../../../../inventory-labels";
import { InventoryLinks, money, quantity } from "../../components";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const receipt = await inventory().receipt((await params).id).catch(error => {
    if (error instanceof CatalogError && (error.status === 400 || error.status === 404)) notFound();
    throw error;
  });
  return <section><div className="page-heading"><div><h1>ใบรับสินค้า</h1><p style={{ overflowWrap: "anywhere" }}>{receipt.receiptNo}</p></div></div><InventoryLinks current="receipts" />
    <div className="catalog-editor"><div className="editor-fields"><div><strong>วันที่รับ</strong><p>{formatThaiDateTime(receipt.receivedAt)}</p></div><div><strong>แหล่งที่มา</strong><p>{sourceLabels[receipt.source]}</p></div><div><strong>ผู้ทำรายการ</strong><p>{receipt.createdBy}</p></div><div><strong>อ้างอิง</strong><p>{receipt.reference ?? "—"}</p></div></div></div>
    <div className="catalog-list"><table className="catalog-table"><thead><tr>{["SKU", "สินค้า", "จำนวน", "ต้นทุน/หน่วย", "ค่าใช้จ่ายจัดสรร", "มูลค่ารับเข้า"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{receipt.items.map(item => <tr key={item.id}><td data-label="SKU">{item.sku}</td><td data-label="สินค้า">{item.name}</td><td data-label="จำนวน">{quantity(item.quantity)} {unitLabels[item.baseUnit]}</td><td data-label="ต้นทุน/หน่วย">{money(item.unitCost)}</td><td data-label="ค่าใช้จ่ายจัดสรร">{money(item.allocatedCost)}</td><td data-label="มูลค่ารับเข้า" className="tabular-nums">{money(item.lineValue)}</td></tr>)}</tbody></table></div>
    <div className="catalog-editor" style={{ marginTop: 16, textAlign: "right" }}><strong>มูลค่ารับเข้ารวม {money(receipt.totalValue)}</strong></div>
  </section>;
}
