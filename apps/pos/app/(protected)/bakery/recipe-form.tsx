"use client";
import { useRef, useState } from "react";
import { TransactionForm } from "../transaction-form";
import { unitLabels } from "../../../inventory-labels";

type Product = { id: string; sku: string; name: string; active: boolean; baseUnit: keyof typeof unitLabels };

export function RecipeForm({ products }: { products: Product[] }) {
  const [lines, setLines] = useState([0]);
  const nextLine = useRef(1);
  if (products.length < 2 || !products.some(product => product.active)) return <p className="catalog-empty">สร้าง SKU วัตถุดิบและสินค้าปลายทางอย่างน้อยสองรายการก่อน</p>;
  const productOption = (product: Product) => <option key={product.id} value={product.id}>{product.sku} · {product.name} ({unitLabels[product.baseUnit]}){product.active ? "" : " · ปิดขาย"}</option>;
  return <TransactionForm endpoint="/api/bakery/recipes" payload={data => {
    const outputProductId = String(data.get("outputProductId"));
    return {
      name: data.get("name"), kind: data.get("kind"), outputProductId,
      outputUnit: products.find(product => product.id === outputProductId)?.baseUnit,
      expectedYield: data.get("expectedYield"),
      ingredients: lines.map(line => {
        const productId = String(data.get(`ingredient-${line}`));
        return { productId, baseUnit: products.find(product => product.id === productId)?.baseUnit, quantity: data.get(`quantity-${line}`) };
      }),
    };
  }}>
    <div className="editor-field"><label htmlFor="recipe-name">ชื่อสูตร / รุ่น</label><input id="recipe-name" name="name" required maxLength={150} placeholder="เช่น คุกกี้ช็อกโกแลต v1" /></div>
    <div className="editor-field"><label htmlFor="recipe-kind">ประเภท</label><select id="recipe-kind" name="kind"><option value="BAKERY">ผลิตเบเกอรี่</option><option value="PACKAGING">แปลงหน่วย / บรรจุ</option></select></div>
    <div className="editor-field"><label htmlFor="output-product">SKU ผลผลิต</label><select id="output-product" name="outputProductId" required defaultValue=""><option value="" disabled>เลือกสินค้าปลายทาง</option>{products.filter(product => product.active).map(productOption)}</select></div>
    <div className="editor-field"><label htmlFor="yield">ผลผลิตมาตรฐานต่อสูตร (หน่วยฐาน)</label><input id="yield" name="expectedYield" type="number" min="0.001" max="999999999.999" step="0.001" required /></div>
    <div className="col-span-full"><h3>วัตถุดิบต่อสูตร</h3><p>ระบุจำนวนตามหน่วยฐาน SKU เช่น 250 กรัม = 0.250 กิโลกรัม</p></div>
    {lines.map((line, index) => <div className="col-span-full editor-fields" key={line}>
      <div className="editor-field"><label htmlFor={`ingredient-${line}`}>วัตถุดิบ {index + 1}</label><select id={`ingredient-${line}`} name={`ingredient-${line}`} defaultValue="" required><option value="" disabled>เลือก SKU วัตถุดิบ</option>{products.map(productOption)}</select></div>
      <div className="editor-field"><label htmlFor={`quantity-${line}`}>จำนวนต่อสูตร</label><input id={`quantity-${line}`} name={`quantity-${line}`} type="number" min="0.001" max="999999999.999" step="0.001" required /></div>
      {lines.length > 1 && <button className="outline-button" type="button" onClick={() => setLines(current => current.filter(id => id !== line))}>นำวัตถุดิบ {index + 1} ออก</button>}
    </div>)}
    <div className="col-span-full"><button type="button" className="outline-button" disabled={lines.length >= Math.min(products.length - 1, 100)} onClick={() => { const id = nextLine.current++; setLines(current => [...current, id]); }}>เพิ่มวัตถุดิบ</button></div>
  </TransactionForm>;
}
