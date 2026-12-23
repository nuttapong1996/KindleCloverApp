import { notFound } from "next/navigation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../../auth";
import { bakery } from "../../../../../bakery";
import { unitLabels } from "../../../../../inventory-labels";
import { money, quantity } from "../../../inventory/components";
import { BakeryLinks, kindLabels } from "../../components";

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const batch = await bakery().batch((await params).id).catch(error => {
    if (error instanceof CatalogError && (error.status === 400 || error.status === 404)) notFound();
    throw error;
  });
  const costs = [
    ["วัตถุดิบจากคลัง", batch.materialCost], ["วัสดุเพิ่มเติม", batch.suppliesCost], ["น้ำ", batch.waterCost],
    ["ไฟ", batch.electricityCost], ["ขนส่ง", batch.transportCost], ["บรรจุภัณฑ์เพิ่มเติม", batch.packagingCost],
    ["ต้นทุนรวม", batch.totalCost], ["ต้นทุนต่อหน่วยดี", batch.unitCost],
  ] as const;
  return <section>
    <div className="page-heading"><div><h1>รายละเอียดรอบผลิต</h1><p>{batch.recipeName} · {kindLabels[batch.kind]} · {formatThaiDateTime(batch.createdAt)}</p></div></div>
    <BakeryLinks current="production" />
    <div className="catalog-editor"><div className="editor-fields">
      <div><strong>ผลผลิต</strong><p>{batch.outputSku} · {batch.outputName}</p></div>
      <div><strong>จำนวนครั้ง / ผลผลิตมาตรฐาน</strong><p>{batch.runs} / {quantity(batch.expectedYield)} {unitLabels[batch.outputUnit]}</p></div>
      <div><strong>ผลผลิตดี / เสีย</strong><p>{quantity(batch.goodQuantity)} / {quantity(batch.lostQuantity)} {unitLabels[batch.outputUnit]}</p></div>
      <div><strong>ผู้บันทึก</strong><p>{batch.createdBy}</p></div>
      {costs.map(([label, value]) => <div key={label}><strong>{label}</strong><p>{money(value)}</p></div>)}
    </div></div>
    <h2>วัตถุดิบที่เบิกจริง</h2>
    <div className="catalog-list"><table className="catalog-table"><thead><tr>{["SKU", "สินค้า", "จำนวน", "ต้นทุนจริง"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{batch.inputs.map(item => <tr key={item.productId}><td data-label="SKU">{item.sku}</td><td data-label="สินค้า">{item.name}</td><td data-label="จำนวน">{quantity(item.quantity)} {unitLabels[item.baseUnit]}</td><td data-label="ต้นทุนจริง">{money(item.cost)}</td></tr>)}</tbody></table></div>
  </section>;
}
