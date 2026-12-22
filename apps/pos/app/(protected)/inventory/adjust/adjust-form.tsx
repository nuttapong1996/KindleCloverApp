"use client";
import { useState } from "react";
import { TransactionForm } from "../../transaction-form";
import { unitLabels } from "../../../../inventory-labels";

type Product = { id: string; name: string; sku: string; baseUnit: keyof typeof unitLabels; quantity: string | null };
export function AdjustForm({ products }: { products: Product[] }) {
  const [kind, setKind] = useState("DECREASE");
  const [id, setId] = useState(products[0]?.id ?? "");
  const product = products.find(row => row.id === id);
  if (!product) return <p className="catalog-empty">เพิ่มสินค้าก่อนปรับสต๊อก</p>;
  return <TransactionForm endpoint="/api/inventory/adjustments" payload={data => ({
    productId: id, baseUnit: product.baseUnit, kind, quantity: data.get("quantity"),
    unitCost: kind === "INCREASE" ? data.get("unitCost") : null, reason: data.get("reason"),
  })}>
    <div className="editor-field"><label htmlFor="product">สินค้า</label><select id="product" value={id} onChange={e => setId(e.target.value)}>{products.map(row => <option key={row.id} value={row.id}>{row.sku} · {row.name}</option>)}</select></div>
    <div className="editor-field"><label htmlFor="kind">ประเภทรายการ</label><select id="kind" value={kind} onChange={e => setKind(e.target.value)}><option value="DECREASE">ปรับลด</option><option value="INCREASE">ปรับเพิ่ม</option><option value="WASTE">ของเสีย</option></select></div>
    <div className="editor-field"><label htmlFor="quantity">จำนวน ({unitLabels[product.baseUnit]})</label><input id="quantity" name="quantity" type="number" min="0.001" step="0.001" required /><small>คงเหลือ {product.quantity ?? "—"}</small></div>
    {kind === "INCREASE" && <div className="editor-field"><label htmlFor="unitCost">ต้นทุนต่อหน่วย (บาท)</label><input id="unitCost" name="unitCost" type="number" min="0" step="0.000001" required /></div>}
    <div className="editor-field col-span-full"><label htmlFor="reason">เหตุผล</label><input id="reason" name="reason" required maxLength={500} /></div>
  </TransactionForm>;
}
