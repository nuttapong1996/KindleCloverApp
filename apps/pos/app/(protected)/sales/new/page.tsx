import { requireUser } from "../../../../auth";
import { catalog } from "../../../../catalog";
import { inventory } from "../../../../inventory";
import { sales } from "../../../../sales";
import { CheckoutForm } from "./checkout-form";
export default async function CheckoutPage() {
  await requireUser();
  const [products, balances, channels] = await Promise.all([catalog().products.list(), inventory().balances(), sales().channels.list()]);
  return <CheckoutForm products={products.filter(p => p.active && p.categoryActive).map(p => ({ ...p, available: balances.find(b => b.id === p.id)?.quantity ?? "0" }))} channels={channels.filter(c => c.active)} />;
}
