import { requireUser } from "../../../auth";
import { bakery } from "../../../bakery";
import { inventory } from "../../../inventory";
import { unitLabels } from "../../../inventory-labels";
import { money, quantity } from "../inventory/components";
import { BakeryLinks, kindLabels } from "./components";
import { RecipeForm } from "./recipe-form";
import { RecipeStatus } from "./recipe-status";

export default async function BakeryPage() {
  await requireUser();
  const [recipes, products] = await Promise.all([bakery().recipes(), inventory().balances()]);
  return <section>
    <div className="page-heading"><div><h1>สูตรเบเกอรี่และต้นทุน</h1><p>สร้างสูตรต่อรอบผลิต หรือสูตรแปลงหน่วยสำหรับบรรจุกล่อง ต้นทุนประมาณการอิงยอดคลังปัจจุบัน</p></div></div>
    <BakeryLinks current="recipes" />
    <RecipeForm products={products} />
    <h2>สูตรที่บันทึก</h2>
    <p>เมื่อต้องการเปลี่ยนสูตร ให้สร้างรุ่นใหม่และปิดสูตรเดิมเพื่อรักษาประวัติรอบผลิต</p>
    <div className="catalog-list">
      {recipes.length ? <table className="catalog-table"><thead><tr>{["สูตร", "ผลผลิตมาตรฐาน", "วัตถุดิบ", "ต้นทุนวัตถุดิบ / สูตร", "ต้นทุนประมาณการ / หน่วย", "ราคาขาย / หน่วย", "สถานะ"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{recipes.map(row => <tr key={row.id}>
          <td data-label="สูตร">{row.name}<br /><small>{kindLabels[row.kind]}</small></td>
          <td data-label="ผลผลิต">{row.outputSku} · {quantity(row.expectedYield)} {unitLabels[row.outputUnit]}</td>
          <td data-label="วัตถุดิบ">{row.ingredients.map(item => <div key={item.productId}>{item.sku} · {quantity(item.quantity)} {unitLabels[item.baseUnit]}{!item.ready && <small> (ตรวจสต๊อก/หน่วย)</small>}</div>)}</td>
          <td data-label="ต้นทุนต่อสูตร">{money(row.estimatedCost)}</td><td data-label="ต้นทุนต่อหน่วย">{money(row.estimatedUnitCost)}</td>
          <td data-label="ราคาขาย">{money(row.outputPrice)}</td><td data-label="สถานะ">{row.active ? "เปิดใช้งาน" : "ปิดใช้งาน"}<RecipeStatus id={row.id} active={row.active} /></td>
        </tr>)}</tbody></table> : <p className="catalog-empty">ยังไม่มีสูตร</p>}
    </div>
  </section>;
}
