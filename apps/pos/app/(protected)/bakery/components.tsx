import Link from "next/link";

export const kindLabels = { BAKERY: "ผลิตเบเกอรี่", PACKAGING: "แปลงหน่วย / บรรจุ" };

export function BakeryLinks({ current }: { current: "recipes" | "production" }) {
  return <nav className="heading-actions" aria-label="เบเกอรี่" style={{ marginBottom: 20 }}>
    <Link href="/bakery" prefetch={false} aria-current={current === "recipes" ? "page" : undefined} className={current === "recipes" ? "primary-button" : "outline-button"}>สูตรและต้นทุน</Link>
    <Link href="/bakery/production" prefetch={false} aria-current={current === "production" ? "page" : undefined} className={current === "production" ? "primary-button" : "outline-button"}>ผลิตและประวัติ</Link>
    <Link href="/inventory" prefetch={false} className="outline-button">คลังสินค้า</Link>
  </nav>;
}
