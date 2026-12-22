"use client";
import { TransactionForm } from "../transaction-form";
export function CashForm({ today }: { today: string }) {
  return <TransactionForm endpoint="/api/finances" payload={data => ({
    direction: data.get("direction"), category: data.get("category"), amount: data.get("amount"), onDate: data.get("onDate"), note: data.get("note"),
  })}>
    <div className="editor-field"><label htmlFor="direction">ประเภท</label><select id="direction" name="direction"><option value="EXPENSE">รายจ่ายอื่น</option><option value="INCOME">รายรับอื่น</option></select></div>
    <div className="editor-field"><label htmlFor="category">หมวดหมู่</label><input id="category" name="category" required maxLength={100} placeholder="เช่น ค่าเช่า" /></div>
    <div className="editor-field"><label htmlFor="amount">จำนวนเงิน (บาท)</label><input id="amount" name="amount" type="number" min="0.01" step="0.01" required /></div>
    <div className="editor-field"><label htmlFor="onDate">วันที่</label><input id="onDate" name="onDate" type="date" defaultValue={today} max={today} required /></div>
    <div className="editor-field col-span-full"><label htmlFor="note">หมายเหตุ</label><input id="note" name="note" maxLength={500} /></div>
  </TransactionForm>;
}
