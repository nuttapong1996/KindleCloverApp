import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { applications, type Application } from "@kindle-clover/shared";
import { AppNavigation } from "./navigation.tsx";

export function AppShell({ application, userName, logout, children }: {
  application: Application;
  userName: string;
  logout: () => Promise<void>;
  children: ReactNode;
}) {
  return (
    <div className={`app-shell app-shell--${application}`}>
      <aside className="app-side">
        <Link href="/" prefetch={false} className="app-brand">
          {/* The bundled, locally hosted app icon is a small, fixed-size static image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pwa/icon-192.png" width={42} height={42} alt="" className="shrink-0 rounded-xl" />
          <span><strong>Kindle Clover</strong><small>{applications[application].name}</small></span>
        </Link>
        <AppNavigation application={application} />
      </aside>
      <div className="app-body">
        <header className="app-header">
          <span className="app-header-title">{applications[application].name}</span>
          <div className="app-account"><span className="truncate">{userName}</span><form action={logout}><button type="submit" className="subtle-button" aria-label="ออกจากระบบ"><LogOut aria-hidden="true" size={18} /><span>ออกจากระบบ</span></button></form></div>
        </header>
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}

export function MenuCards({ title, items }: { title: string; items: { href: string; title: string; description: string; value?: number }[] }) {
  return (
    <section aria-labelledby="menu-cards-heading">
      <div className="page-heading"><h1 id="menu-cards-heading">{title}</h1></div>
      <div className="menu-cards">
        {items.map(item => <Link href={item.href} key={item.href} prefetch={false} className="menu-card">
          <div><h2>{item.title}</h2>{item.value !== undefined && <strong className="menu-card-value tabular-nums">{item.value.toLocaleString("th-TH")}</strong>}<p>{item.description}</p></div>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>)}
      </div>
    </section>
  );
}
