import { requireUser } from "../../../auth";
import { inventory } from "../../../inventory";
import { unitLabels } from "../../../inventory-labels";
import { InventoryLinks, money, quantity } from "./components";

export default async function InventoryPage() {
  await requireUser();
  const products = await inventory().balances();
  return <section><div className="page-heading"><div><h1>คลังสินค้า</h1><p>{products.length} SKU · ใกล้หมด {products.filter(product => product.lowStock).length} รายการ</p></div></div>
    <InventoryLinks current="stock" />
    <div className="catalog-list">{products.length === 0 ? <p className="catalog-empty">ยังไม่มีสินค้า</p> : <table className="catalog-table">
      <thead><tr>{["SKU", "สินค้า", "คงเหลือ", "หน่วย", "ต้นทุนเฉลี่ย/หน่วย", "มูลค่าคลัง", "ขั้นต่ำ", "สถานะ"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{products.map(product => <tr key={product.id}>
        <td data-label="SKU">{product.sku}</td><td data-label="สินค้า">{product.name}</td><td data-label="คงเหลือ" className="tabular-nums">{quantity(product.quantity)}</td>
        <td data-label="หน่วย">{unitLabels[product.baseUnit]}</td><td data-label="ต้นทุนเฉลี่ย/หน่วย" className="tabular-nums">{money(product.avgUnitCost)}</td>
        <td data-label="มูลค่าคลัง" className="tabular-nums">{money(product.inventoryValue)}</td><td data-label="ขั้นต่ำ">{quantity(product.minStock)}</td>
        <td data-label="สถานะ"><span className={`status-pill${product.lowStock ? " status-pill--warning" : product.active && product.quantity !== null ? " status-pill--active" : ""}`}>{product.quantity === null ? "ตรวจสอบยอด" : !product.active ? "ปิดขาย" : product.lowStock ? "ใกล้หมด" : "ปกติ"}</span></td>
      </tr>)}</tbody>
    </table>}</div></section>;
}
