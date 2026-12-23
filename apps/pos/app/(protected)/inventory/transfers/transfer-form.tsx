"use client";
import { useState } from "react";
import { TransactionForm } from "../../transaction-form";

type Source = { id: string; label: string; remainingKg: string; unitCost: string };
type Product = { id: string; sku: string; name: string };

export function TransferForm({ sources, products }: { sources: Source[]; products: Product[] }) {
  const [selected, setSelected] = useState("");
  const source = sources.find(row => row.id === selected) ?? sources[0];
  if (!source || !products.length) return <p className="catalog-empty">ต้องมีรอบปลูกที่ปิดแล้วและยังมีผลผลิตเหลือ พร้อม SKU หน่วยกิโลกรัมที่เปิดขาย</p>;
  return <TransactionForm endpoint="/api/inventory/transfers" payload={data => ({
    cycleId: source.id, productId: data.get("productId"), quantityKg: data.get("quantityKg"), expectedUnitCost: source.unitCost,
  })}>
    <div className="editor-field"><label htmlFor="cycle">รอบปลูกต้นทาง</label><select id="cycle" value={source.id} onChange={event => setSelected(event.target.value)}>
      {sources.map(row => <option key={row.id} value={row.id}>{row.label} · เหลือ {row.remainingKg} kg</option>)}</select></div>
    <div className="editor-field"><label htmlFor="product">SKU ปลายทาง</label><select id="product" name="productId" required>
      {products.map(row => <option key={row.id} value={row.id}>{row.sku} · {row.name}</option>)}</select></div>
    <div className="editor-field"><label htmlFor="quantity">น้ำหนักโอน (kg)</label><input id="quantity" name="quantityKg" type="number" min="0.001" max={source.remainingKg} step="0.001" required /></div>
    <div className="editor-field"><label htmlFor="unit-cost">ต้นทุนจาก Farm (บาท/kg)</label><output id="unit-cost">{source.unitCost}</output><small>ผลผลิตที่ยังโอนได้ {source.remainingKg} kg</small></div>
  </TransactionForm>;
}
