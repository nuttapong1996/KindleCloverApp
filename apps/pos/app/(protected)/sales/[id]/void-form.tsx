"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
export function VoidForm({ id, total }: { id: string; total: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (!uncertain && (!reason.trim() || !confirmed))) return;
    setPending(true); setError("");
    request.current ??= JSON.stringify({ requestId: crypto.randomUUID(), reason, refundConfirmed: true });
    try {
      const response = await fetch(`/api/sales/${id}/void`, { method: "POST", headers: { "Content-Type": "application/json" }, body: request.current, cache: "no-store" });
      const result = await response.json();
      if (response.ok) { router.refresh(); return; }
      if (response.status >= 500 || response.status === 401 || response.status === 403) setUncertain(true);
      else { request.current = null; setConfirmed(false); setUncertain(false); }
      setError(result.error ?? "ยกเลิกบิลไม่สำเร็จ");
    } catch { setUncertain(true); setError("ยังไม่ทราบผล กรุณาลองส่งคำขอเดิม"); }
    finally { setPending(false); }
  }
  if (!open) return <button type="button" className="outline-button" onClick={() => setOpen(true)}>ยกเลิกบิลทั้งใบ</button>;
  return <form className="catalog-editor mt-4" onSubmit={submit}>
    <h2>ยกเลิกทั้งบิล</h2><p>ยอดที่ต้องคืนผู้ซื้อ ฿{total} สินค้าทั้งหมดจะคืนเข้าสต๊อก</p>
    <fieldset className="editor-fields" disabled={pending || uncertain}>
      <div className="editor-field col-span-full"><label htmlFor="reason">เหตุผล</label><input id="reason" required maxLength={500} value={reason} onChange={e => { setReason(e.target.value); setConfirmed(false); }} /></div>
      <label className="checkbox-label col-span-full"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />ยืนยันว่าคืนเงินเต็มจำนวนจริงแล้ว</label>
    </fieldset>
    {error && <p role="alert" className="catalog-error">{error}</p>}
    <div className="editor-actions"><button type="button" className="outline-button" disabled={pending || uncertain} onClick={() => setOpen(false)}>ปิด</button><button type="submit" className="primary-button" disabled={pending || (!uncertain && (!reason.trim() || !confirmed))}>{pending ? "กำลังบันทึก…" : uncertain ? "ส่งคำขอเดิมอีกครั้ง" : "ยืนยันยกเลิกบิล"}</button></div>
  </form>;
}
