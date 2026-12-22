import type { ReactNode } from "react";
import { AppShell } from "@kindle-clover/ui/shell";
import { requireUser, signOut } from "../../auth";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  async function logout() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }
  return <AppShell application="farm" userName={user.name ?? user.email ?? ""} logout={logout}>{children}</AppShell>;
}
