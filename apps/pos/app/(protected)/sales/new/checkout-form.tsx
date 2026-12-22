"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Product = { id: string; sku: string; name: string; categoryName: string; priceThb: string; baseUnit: string; available: string };
type Channel = { id: string; name: string; feeType: string | null; feeRate: string | null };
const units: Record<string, string> = { PIECE: "ชิ้น", BOX: "กล่อง", PACK: "แพ็ก", KG: "กก." };
function scaled(value: string, scale: number) {
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > scale || whole.length > 10) return null;
  return BigInt(whole + fraction.padEnd(scale, "0"));
}
function format(cents: bigint) { return `${cents / 100n}.${(cents % 100n).toString().padStart(2, "0")}`; }
function lineCents(product: Product, quantity: string) {
  const count = scaled(quantity, 3);
  const price = scaled(product.priceThb, 6);
  return count === null || price === null ? null : (count * price + 5000000n) / 10000000n;
}
export function CheckoutForm({ products, channels }: { products: Product[]; channels: Channel[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [cart, setCart] = useState<Record<string, string>>({});
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [discount, setDiscount] = useState("0");
  const [feeOverride, setFeeOverride] = useState("");
  const [method, setMethod] = useState("CASH");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const request = useRef<{ id: string; body: string } | null>(null);
  const lines = products.filter(p => p.id in cart);
  const subtotal = lines.reduce((amount, p) => amount + (lineCents(p, cart[p.id]) ?? 0n), 0n);
  const reduction = scaled(discount, 2);
  const total = reduction !== null && reduction <= subtotal ? subtotal - reduction : null;
  const cash = scaled(tendered, 2);
  const valid = lines.length > 0 && lines.every(p => {
    const qty = scaled(cart[p.id], 3);
    return qty !== null && qty > 0n && qty <= (scaled(p.available, 3) ?? 0n);
  }) && total !== null && (method === "TRANSFER" || (cash !== null && cash >= total));
  const channel = channels.find(c => c.id === channelId);
  const rate = scaled(channel?.feeRate ?? "0", 4) ?? 0n;
  const fee = feeOverride ? scaled(feeOverride, 2) : total === null ? null : channel?.feeType === "PERCENT" ? (total * rate + 500000n) / 1000000n : (rate + 50n) / 100n;
  function changeQty(id: string, quantity: string) {
    setConfirmed(false);
    setCart(previous => ({ ...previous, [id]: quantity }));
  }
  function add(p: Product) {
    const qty = (scaled(cart[p.id] ?? "0", 3) ?? 0n) + 1000n;
    changeQty(p.id, `${qty / 1000n}.${(qty % 1000n).toString().padStart(3, "0")}`);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (!uncertain && (!valid || !confirmed || fee === null))) return;
    setPending(true); setError("");
    if (!request.current) {
      const id = crypto.randomUUID();
      request.current = { id, body: JSON.stringify({ requestId: id, channelId, discount, feeOverride, method, tenderedAmount: method === "CASH" ? tendered : null, reference, confirmed: true,
        items: lines.map(p => ({ productId: p.id, baseUnit: p.baseUnit, expectedPrice: p.priceThb, quantity: cart[p.id] })) }) };
    }
    try {
      const response = await fetch("/api/sales", { method: "POST", headers: { "Content-Type": "application/json" }, body: request.current.body, cache: "no-store" });
      const result = await response.json();
      if (response.ok) { router.replace(`/sales/${result.id}`); return; }
      if (response.status === 401) { setUncertain(true); setError("Session หมดอายุ กรุณาเข้าสู่ระบบอีกแท็บแล้วลองส่งรายการเดิม"); return; }
      if (response.status >= 500 || response.status === 403) { setUncertain(true); }
      else { request.current = null; setConfirmed(false); setUncertain(false); }
      setError(result.error ?? "บันทึกไม่สำเร็จ");
    } catch { setUncertain(true); setError("ยังไม่ทราบผลการบันทึก กรุณาลองส่งคำขอเดิมอีกครั้ง"); }
    finally { setPending(false); }
  }
  return <section className="catalog-screen">
    <div className="page-heading"><h1>ขายสินค้า</h1><Link href="/channels" className="outline-button">ช่องทางขาย</Link></div>
    {!channels.length && <p className="catalog-message">เพิ่มช่องทางขายก่อนเริ่มขาย</p>}
    <form onSubmit={submit} className="catalog-editor">
      <fieldset className="editor-fields" disabled={pending || uncertain}>
        <div className="editor-field"><label htmlFor="search">ค้นสินค้า</label><input id="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="ชื่อหรือ SKU" /></div>
        <div className="editor-field"><label htmlFor="category">หมวดหมู่</label><select id="category" value={category} onChange={e => setCategory(e.target.value)}><option value="">ทั้งหมด</option>{[...new Set(products.map(p => p.categoryName))].map(c => <option key={c}>{c}</option>)}</select></div>
        <div className="col-span-full grid gap-2 grid-cols-2 sm:grid-cols-3">{products.filter(p => (!category || p.categoryName === category) && `${p.sku} ${p.name}`.toLowerCase().includes(query.toLowerCase())).map(p => <button className="outline-button" key={p.id} type="button" disabled={p.available === "0"} onClick={() => add(p)}>{p.name} · ฿{p.priceThb} / {units[p.baseUnit]} (เหลือ {p.available})</button>)}</div>
        <h2 className="col-span-full">ตะกร้า</h2>
        {!lines.length && <p>เลือกสินค้าเพื่อเพิ่มในตะกร้า</p>}
        {lines.map(p => <div className="editor-field col-span-full" key={p.id}><label htmlFor={p.id}>{p.name} · {units[p.baseUnit]} · ฿{format(lineCents(p, cart[p.id]) ?? 0n)}</label><div className="flex gap-2 items-center"><button className="outline-button" type="button" onClick={() => { const qty = scaled(cart[p.id], 3) ?? 0n; const next = qty > 1000n ? qty - 1000n : 0n; changeQty(p.id, `${next / 1000n}.${(next % 1000n).toString().padStart(3,"0")}`); }}>−</button><input id={p.id} inputMode="decimal" value={cart[p.id]} onChange={e => changeQty(p.id, e.target.value)} /><button className="outline-button" type="button" onClick={() => add(p)}>+</button><button className="subtle-button" type="button" onClick={() => { setConfirmed(false); setCart(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => id !== p.id))); }}>ลบ</button></div></div>)}
        <div className="editor-field"><label htmlFor="channel">ช่องทางขาย</label><select id="channel" required value={channelId} onChange={e => { setChannelId(e.target.value); setConfirmed(false); }}>{channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div className="editor-field"><label htmlFor="discount">ส่วนลด (บาท)</label><input id="discount" inputMode="decimal" value={discount} onChange={e => { setDiscount(e.target.value); setConfirmed(false); }} required /></div>
        <div className="editor-field"><label htmlFor="fee">ค่าธรรมเนียมจริง (บาท)</label><input id="fee" inputMode="decimal" value={feeOverride} onChange={e => { setFeeOverride(e.target.value); setConfirmed(false); }} placeholder="ใช้ค่าเริ่มต้นช่องทาง" /></div>
        <div className="editor-field"><label htmlFor="method">รับชำระ</label><select id="method" value={method} onChange={e => { setMethod(e.target.value); setConfirmed(false); }}><option value="CASH">เงินสด</option><option value="TRANSFER">เงินโอน / PromptPay</option></select></div>
        {method === "CASH" && <div className="editor-field"><label htmlFor="cash">รับเงินสด (บาท)</label><input id="cash" inputMode="decimal" value={tendered} onChange={e => { setTendered(e.target.value); setConfirmed(false); }} required /></div>}
        <div className="editor-field"><label htmlFor="reference">ข้อมูลอ้างอิง</label><input id="reference" value={reference} onChange={e => { setReference(e.target.value); setConfirmed(false); }} maxLength={250} /></div>
        <div className="col-span-full"><p>ยอดสินค้า ฿{format(subtotal)}</p><h2>ยอดสุทธิ {total === null ? "ตรวจสอบส่วนลด" : `฿${format(total)}`}</h2><p>ค่าธรรมเนียม {fee === null ? "ตรวจสอบยอด" : `฿${format(fee)}`}</p>{method === "CASH" && <p>เงินทอน {cash !== null && total !== null && cash >= total ? `฿${format(cash - total)}` : "—"}</p>}</div>
        <label className="checkbox-label col-span-full"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />ยืนยันว่าได้รับชำระเงินเต็มจำนวนแล้ว</label>
      </fieldset>
      {error && <p role="alert" className="catalog-error">{error}</p>}
      <button className="primary-button" type="submit" disabled={pending || (!uncertain && (!valid || !confirmed || !channelId || fee === null))}>{pending ? "กำลังบันทึก…" : uncertain ? "ส่งคำขอเดิมอีกครั้ง" : "ยืนยันการขาย"}</button>
    </form>
  </section>;
}
