import { createApplicationAuth } from "@kindle-clover/auth";
import { redirect } from "next/navigation";
import { cache } from "react";

export const { handlers, auth, signIn, signOut } = createApplicationAuth("farm");

export const getCurrentUser = cache(async () => {
  const session = await auth();
  return session?.user?.id ? session.user : null;
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
