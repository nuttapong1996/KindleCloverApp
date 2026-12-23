"use client";
import { useState } from "react";
import { TransactionForm } from "../../transaction-form";
import { unitLabels } from "../../../../inventory-labels";
import { money } from "../../inventory/components";

type Recipe = { id: string; name: string; kind: "BAKERY" | "PACKAGING"; outputSku: string; outputUnit: keyof typeof unitLabels; expectedYield: string; estimatedCost: string | null; ready: boolean };
const overheadFields = [
  ["suppliesCost", "วัสดุเพิ่มเติม"], ["waterCost", "น้ำ"], ["electricityCost", "ไฟ"],
  ["transportCost", "ขนส่ง"], ["packagingCost", "บรรจุภัณฑ์เพิ่มเติม"],
] as const;

export function ProductionForm({ recipes }: { recipes: Recipe[] }) {
  const [selected, setSelected] = useState("");
  const [runs, setRuns] = useState("1");
  const recipe = recipes.find(row => row.id === selected) ?? recipes[0];
  if (!recipe) return <p className="catalog-empty">สร้างและเปิดใช้งานสูตรก่อนบันทึกรอบผลิต</p>;
  const yieldEstimate = Number(recipe.expectedYield) * Number(runs);
  const costEstimate = recipe.estimatedCost === null ? null : (Number(recipe.estimatedCost) * Number(runs)).toFixed(2);
  return <TransactionForm endpoint="/api/bakery/production" payload={data => ({
    recipeId: recipe.id, runs: Number(runs), goodQuantity: data.get("goodQuantity"), lostQuantity: data.get("lostQuantity"),
    ...Object.fromEntries(overheadFields.map(([name]) => [name, data.get(name) || "0"])),
  })}>
    <div className="editor-field"><label htmlFor="recipe">สูตร</label><select id="recipe" value={recipe.id} onChange={event => setSelected(event.target.value)}>
      {recipes.map(row => <option key={row.id} value={row.id}>{row.name} · {row.outputSku}</option>)}</select></div>
    <div className="editor-field"><label htmlFor="runs">จำนวนครั้งตามสูตร</label><input id="runs" name="runs" type="number" min="1" max="100000" step="1" value={runs} onChange={event => setRuns(event.target.value)} required /></div>
    <div className="editor-field col-span-full"><p>ผลผลิตมาตรฐาน {yieldEstimate.toLocaleString("th-TH", { maximumFractionDigits: 3 })} {unitLabels[recipe.outputUnit]} · ต้นทุนวัตถุดิบประมาณ {money(costEstimate)}</p>
      {recipe.kind === "PACKAGING" && <small>จำนวนดีและเสียรวมกันต้องเท่ากับผลผลิตมาตรฐาน</small>}
      {!recipe.ready && <small>ตรวจสอบสต๊อกหรือหน่วย SKU ก่อนผลิต</small>}</div>
    <div className="editor-field"><label htmlFor="good-quantity">ผลผลิตดี ({unitLabels[recipe.outputUnit]})</label><input id="good-quantity" name="goodQuantity" type="number" min="0" max="999999999.999" step="0.001" required /></div>
    <div className="editor-field"><label htmlFor="lost-quantity">ผลผลิตเสีย ({unitLabels[recipe.outputUnit]})</label><input id="lost-quantity" name="lostQuantity" type="number" min="0" max="999999999.999" step="0.001" defaultValue="0" required /></div>
    <div className="col-span-full"><h3>ต้นทุนเพิ่มของรอบ (บาท)</h3><p>ระบุค่าใช้จ่ายที่ยังไม่ได้รวมในวัตถุดิบตามสูตร ต้นทุนทั้งหมดจะเข้าผลผลิตดี หากเสียทั้งหมดจะเป็นผลขาดทุนจากการผลิต</p></div>
    {overheadFields.map(([name, label]) => <div className="editor-field" key={name}><label htmlFor={name}>{label}</label><input id={name} name={name} type="number" min="0" max="9999999999.99" step="0.01" defaultValue="0" required /></div>)}
  </TransactionForm>;
}
