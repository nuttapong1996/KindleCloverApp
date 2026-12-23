"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function RetryTransfer({ payload }: { payload: { requestId: string; cycleId: string; productId: string; quantityKg: string; expectedUnitCost: string } }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function retry() {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/inventory/transfers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) setMessage(result.error ?? "ดำเนินการไม่สำเร็จ");
      router.refresh();
    } catch { setMessage("ยังไม่ทราบผล กรุณาลองใหม่"); }
    finally { setPending(false); }
  }
  return <><button type="button" className="outline-button" disabled={pending} onClick={retry}>{pending ? "กำลังโอน…" : "ดำเนินการต่อ"}</button>{message && <p role="alert">{message}</p>}</>;
}
