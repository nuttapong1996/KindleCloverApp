import { requireUser } from "../../../../auth";
import { inventory } from "../../../../inventory";
import { InventoryLinks } from "../components";
import { AdjustForm } from "./adjust-form";
export default async function AdjustPage() {
  await requireUser();
  const products = await inventory().balances();
  return <section><div className="page-heading"><h1>ปรับสต๊อกและของเสีย</h1></div><InventoryLinks current="adjust" />
    <AdjustForm products={products} />
  </section>;
}
