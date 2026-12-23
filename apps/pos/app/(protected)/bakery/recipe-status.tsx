"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function RecipeStatus({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function update() {
    setPending(true); setError("");
    try {
      const result = await fetch(`/api/bakery/recipes/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: !active }) });
      if (!result.ok) setError((await result.json()).error ?? "เปลี่ยนสถานะไม่สำเร็จ");
      router.refresh();
    } catch { setError("ตรวจสอบสถานะล่าสุดแล้วลองอีกครั้ง"); }
    finally { setPending(false); }
  }
  return <><button type="button" className="outline-button" onClick={update} disabled={pending}>{pending ? "กำลังบันทึก…" : active ? "ปิดสูตร" : "เปิดสูตร"}</button>{error && <p role="alert">{error}</p>}</>;
}
