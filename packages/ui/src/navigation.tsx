"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Sprout, ListTodo, Wheat, Ellipsis, ShoppingCart, Package, History } from "lucide-react";
import type { Application } from "@kindle-clover/shared";

const farmNavigation = [
  { label: "หน้าหลัก", href: "/", icon: House, available: true },
  { label: "รอบปลูก", href: "/cycles", icon: Sprout, available: true },
  { label: "งาน", href: "/tasks", icon: ListTodo, available: true },
  { label: "เก็บเกี่ยว", href: "/harvests", icon: Wheat, available: true },
  { label: "เพิ่มเติม", href: "/more", icon: Ellipsis, available: true },
];
const posNavigation = [
  { label: "หน้าหลัก", href: "/", icon: House, available: true },
  { label: "ขาย", href: "/sales/new", icon: ShoppingCart, available: true },
  { label: "สินค้า", href: "/products", icon: Package, available: true },
  { label: "ประวัติ", href: "/sales", icon: History, available: true },
  { label: "เพิ่มเติม", href: "/more", icon: Ellipsis, available: true },
];

export function AppNavigation({ application }: { application: Application }) {
  const path = usePathname();
  const current = application === "farm" && (path === "/varieties" || path === "/plots" || path === "/activities" || path === "/costs") ? "/more" :
    application === "pos" && path.startsWith("/sales/") && path !== "/sales/new" ? "/sales" :
    application === "pos" && (path === "/categories" || path.startsWith("/inventory")) ? "/products" : path;
  const entries = application === "farm" ? farmNavigation : posNavigation;
  return (
    <nav className="app-navigation" aria-label="เมนูหลัก">
      {entries.map(({ label, href, icon: Icon, available }) => {
        const content = <><Icon aria-hidden="true" size={21} strokeWidth={1.75} /><span>{label}</span></>;
        return available ? (
          <Link key={href} href={href} prefetch={false} className={`nav-item${current === href ? " nav-item--active" : ""}`} aria-current={current === href ? "page" : undefined}>{content}</Link>
        ) : <span key={href} className="nav-item nav-item--disabled" aria-disabled="true" title="อยู่ระหว่างการพัฒนา">{content}</span>;
      })}
    </nav>
  );
}
