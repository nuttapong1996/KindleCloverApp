import Link from "next/link";
import { formatThaiDateTime } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../auth";
import { bakery } from "../../../../bakery";
import { unitLabels } from "../../../../inventory-labels";
import { InventoryPagination, money, paginationPage, quantity } from "../../inventory/components";
import { BakeryLinks } from "../components";
import { ProductionForm } from "./production-form";

export default async function ProductionPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser();
  const page = paginationPage((await searchParams).page);
  const [recipes, history] = await Promise.all([bakery().recipes(), bakery().batches(page)]);
  return <section>
    <div className="page-heading"><div><h1>รอบผลิตและบรรจุ</h1><p>บันทึกผลผลิตจริงเพื่อตัดวัตถุดิบและเพิ่มสต๊อกสินค้าสำเร็จรูป</p></div></div>
    <BakeryLinks current="production" />
    <ProductionForm recipes={recipes.filter(row => row.active)} />
    <h2>ประวัติการผลิต</h2>
    <div className="catalog-list">{history.items.length ? <table className="catalog-table"><thead><tr>{["วันเวลา", "สูตร", "SKU ผลผลิต", "ดี / เสีย", "ต้นทุนรวม", "ต้นทุนต่อหน่วย", "รายละเอียด"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{history.items.map(row => <tr key={row.id}>
        <td data-label="วันเวลา">{formatThaiDateTime(row.createdAt)}</td><td data-label="สูตร">{row.recipeName}</td><td data-label="SKU ผลผลิต">{row.outputSku}</td>
        <td data-label="ดี / เสีย">{quantity(row.goodQuantity)} / {quantity(row.lostQuantity)} {unitLabels[row.outputUnit]}</td><td data-label="ต้นทุนรวม">{money(row.totalCost)}</td>
        <td data-label="ต้นทุนต่อหน่วย">{money(row.unitCost)}</td><td data-label="รายละเอียด"><Link href={`/bakery/production/${row.id}`}>ดูรอบผลิต</Link></td>
      </tr>)}</tbody></table> : <p className="catalog-empty">ยังไม่มีรอบผลิต</p>}</div>
    <InventoryPagination path="/bakery/production" {...history} />
  </section>;
}
