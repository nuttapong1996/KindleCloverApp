"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export function TransactionForm({ endpoint, payload, children }: {
  endpoint: string; payload: (data: FormData) => object; children: ReactNode;
}) {
  const router = useRouter();
  const body = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || body.current && !uncertain) return;
    const form = event.currentTarget;
    body.current ??= JSON.stringify({ ...payload(new FormData(form)), requestId: crypto.randomUUID() });
    setPending(true); setMessage(""); setSuccess(false);
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: body.current });
      const result = await response.json();
      if (response.ok) {
        body.current = null; setUncertain(false); setSuccess(true); setMessage("บันทึกเรียบร้อย"); form.reset(); router.refresh();
      } else {
        const retry = response.status >= 500 || response.status === 401 || response.status === 403;
        setUncertain(retry);
        if (!retry) body.current = null;
        setMessage(result.error ?? "บันทึกไม่สำเร็จ");
      }
    } catch {
      setUncertain(true); setMessage("ยังไม่ทราบผล กรุณาส่งคำขอเดิมอีกครั้ง");
    } finally { setPending(false); }
  }
  return <form className="catalog-editor" onSubmit={submit}>
    <fieldset className="editor-fields" disabled={pending || uncertain}>{children}</fieldset>
    {message && <p role={success ? "status" : "alert"} className={success ? "" : "catalog-error"}>{message}</p>}
    <div className="editor-actions"><button className="primary-button" type="submit" disabled={pending}>{pending ? "กำลังบันทึก…" : uncertain ? "ส่งคำขอเดิมอีกครั้ง" : "บันทึก"}</button></div>
  </form>;
}
