"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { unitLabels } from "../../../../inventory-labels";

type ProductChoice = { id: string; sku: string; name: string; baseUnit: keyof typeof unitLabels; active: boolean };
type Line = { id: number; productId: string; quantity: string; unitCost: string; allocatedCost: string };
const blankLine = (id: number): Line => ({ id, productId: "", quantity: "", unitCost: "", allocatedCost: "0" });

export function ReceiptForm({ products, initialReceivedAt }: { products: ProductChoice[]; initialReceivedAt: string }) {
  const router = useRouter();
  const [receivedAt, setReceivedAt] = useState(initialReceivedAt);
  const [source, setSource] = useState("PURCHASE");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState([blankLine(0)]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const nextLine = useRef(1);
  const requestId = useRef<string | null>(null);

  function change(id: number, key: keyof Omit<Line, "id">, value: string) {
    setLines(current => current.map(line => line.id === id ? { ...line, [key]: value } : line));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!navigator.onLine) { setError("ขณะนี้ออฟไลน์ กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนบันทึก"); return; }
    const items = lines.map(line => {
      const product = products.find(item => item.id === line.productId);
      return { productId: line.productId, baseUnit: product?.baseUnit, quantity: line.quantity, unitCost: line.unitCost, allocatedCost: line.allocatedCost };
    });
    if (items.some(item => !item.baseUnit)) { setError("กรุณาเลือกสินค้าทุกรายการ"); return; }
    requestId.current ??= crypto.randomUUID();
    const timestamp = receivedAt.length === 16 ? `${receivedAt}:00+07:00` : `${receivedAt}+07:00`;
    setPending(true); setError("");
    try {
      const response = await fetch("/api/inventory/receipts", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: requestId.current, receivedAt: timestamp, source, reference, items }) });
      if (response.status === 401) { router.replace("/login"); return; }
      const result = await response.json().catch(() => null) as { id?: string; error?: string; fields?: Record<string, string> } | null;
      if (!response.ok || !result?.id) {
        setError([result?.error ?? "รับสินค้าไม่สำเร็จ", ...Object.values(result?.fields ?? {})].join(" · "));
        return;
      }
      router.push(`/inventory/receipts/${result.id}`);
      router.refresh();
    } catch { setError("การเชื่อมต่อขัดข้อง กรุณาลองบันทึกรายการเดิมอีกครั้งเพื่อตรวจสอบว่าระบบได้รับรายการแล้วหรือไม่"); }
    finally { setPending(false); }
  }

  return <form className="catalog-editor" onSubmit={save}>
    {error && <p className="catalog-error" role="alert">{error}</p>}
    <fieldset className="editor-fields" disabled={pending || !products.length}>
      <div className="editor-field"><label htmlFor="received-at">วันที่และเวลารับ (ประเทศไทย)</label><input id="received-at" type="datetime-local" value={receivedAt} required onChange={event => setReceivedAt(event.target.value)} /></div>
      <div className="editor-field"><label htmlFor="receipt-source">แหล่งที่มา</label><select id="receipt-source" value={source} onChange={event => setSource(event.target.value)}><option value="PURCHASE">ซื้อมา</option><option value="SELF_PRODUCED">ผลิตเอง</option></select></div>
      <div className="editor-field"><label htmlFor="reference">ข้อมูลอ้างอิง</label><input id="reference" value={reference} maxLength={250} onChange={event => setReference(event.target.value)} placeholder="เช่น เลขใบสั่งซื้อ" /></div>
    </fieldset>
    <div className="receipt-lines">
      {lines.map((line, index) => {
        const product = products.find(item => item.id === line.productId);
        return <fieldset key={line.id} className="receipt-line" disabled={pending || !products.length}>
          <div className="editor-heading"><h2>รายการที่ {index + 1}</h2><button className="subtle-button" type="button" aria-label={`ลบรายการที่ ${index + 1}`} onClick={() => setLines(current => current.filter(item => item.id !== line.id))} disabled={lines.length === 1 || pending}><Trash2 size={18} aria-hidden="true" />ลบ</button></div>
          <div className="editor-fields">
            <div className="editor-field"><label htmlFor={`product-${line.id}`}>สินค้า</label><select id={`product-${line.id}`} required value={line.productId} onChange={event => change(line.id, "productId", event.target.value)}><option value="">เลือกสินค้า</option>{products.map(item => <option key={item.id} value={item.id}>{item.sku} · {item.name}{item.active ? "" : " (ปิดขาย)"}</option>)}</select></div>
            <div className="editor-field"><label htmlFor={`quantity-${line.id}`}>จำนวน{product ? ` (${unitLabels[product.baseUnit]})` : ""}</label><input id={`quantity-${line.id}`} required inputMode="decimal" value={line.quantity} onChange={event => change(line.id, "quantity", event.target.value)} /></div>
            <div className="editor-field"><label htmlFor={`cost-${line.id}`}>ต้นทุนต่อหน่วย (บาท)</label><input id={`cost-${line.id}`} required inputMode="decimal" value={line.unitCost} onChange={event => change(line.id, "unitCost", event.target.value)} /></div>
            <div className="editor-field"><label htmlFor={`allocation-${line.id}`}>ค่าใช้จ่ายจัดสรร (บาท)</label><input id={`allocation-${line.id}`} required inputMode="decimal" value={line.allocatedCost} onChange={event => change(line.id, "allocatedCost", event.target.value)} /><small>เช่น ค่าขนส่งที่แบ่งให้รายการนี้</small></div>
          </div>
        </fieldset>;
      })}
    </div>
    <button type="button" className="outline-button" disabled={pending || !products.length} onClick={() => { const id = nextLine.current++; setLines(current => [...current, blankLine(id)]); }}><Plus size={18} aria-hidden="true" />เพิ่มรายการ</button>
    <div className="editor-actions"><button type="submit" className="primary-button" disabled={pending || !products.length}>{pending ? "กำลังบันทึก…" : "ยืนยันรับสินค้า"}</button></div>
  </form>;
}
