import { LoginScreen } from "@kindle-clover/ui";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../auth";
import { login } from "./actions";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { error } = await searchParams;
  return <LoginScreen application="farm" action={login} hasError={Boolean(error)} />;
}
