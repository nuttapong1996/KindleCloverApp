import Link from "next/link";
import { formatDecimal } from "@kindle-clover/shared";
import { pageSchema } from "@kindle-clover/validation";

export function InventoryLinks({ current }: { current: "stock" | "receive" | "receipts" | "movements" | "adjust" | "transfers" }) {
  const links = [
    { key: "stock", href: "/inventory", label: "คงเหลือ" },
    { key: "receive", href: "/inventory/receive", label: "รับสินค้า" },
    { key: "bakery", href: "/bakery", label: "เบเกอรี่ / ผลิต" },
    { key: "transfers", href: "/inventory/transfers", label: "โอนจากฟาร์ม" },
    { key: "receipts", href: "/inventory/receipts", label: "ใบรับสินค้า" },
    { key: "adjust", href: "/inventory/adjust", label: "ปรับสต๊อก / ของเสีย" },
    { key: "movements", href: "/inventory/movements", label: "ประวัติสต๊อก" },
  ];
  return <nav className="heading-actions" aria-label="คลังสินค้า" style={{ marginBottom: 20 }}>
    {links.map(link => <Link key={link.key} href={link.href} prefetch={false} aria-current={current === link.key ? "page" : undefined} className={current === link.key ? "primary-button" : "outline-button"}>{link.label}</Link>)}
  </nav>;
}
export function money(value: string | null) { return value === null ? "—" : `฿${formatDecimal(value, 2)}`; }
export function quantity(value: string | null) { return value === null ? "—" : formatDecimal(value); }
export function paginationPage(value: unknown) { const result = pageSchema.safeParse(value ?? 1); return result.success ? result.data : 1; }
export function InventoryPagination({ path, page, total, pageSize }: { path: string; page: number; total: number; pageSize: number }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  return <div className="heading-actions" style={{ justifyContent: "space-between", marginTop: 16 }}>
    <span>{total.toLocaleString("th-TH")} รายการ · หน้า {page} / {last}</span>
    <div className="heading-actions">{page > 1 && <Link className="outline-button" prefetch={false} href={`${path}?page=${Math.min(last, page - 1)}`}>ก่อนหน้า</Link>}
      {page < last && <Link className="outline-button" prefetch={false} href={`${path}?page=${page + 1}`}>ถัดไป</Link>}</div>
  </div>;
}
