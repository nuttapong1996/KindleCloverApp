import Link from "next/link";
import { bangkokDateTimeLocal } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../../auth";
import { catalog } from "../../../../catalog";
import { InventoryLinks } from "../components";
import { ReceiptForm } from "./receipt-form";
import "./receipt.css";

export default async function ReceivePage() {
  await requireUser();
  const products = await catalog().products.list();
  return <section><div className="page-heading"><h1>รับสินค้าเข้าคลัง</h1></div><InventoryLinks current="receive" />
    {products.length === 0 ? <p className="catalog-message">กรุณา <Link href="/products" prefetch={false}>เพิ่มสินค้า</Link> ก่อนรับเข้าคลัง</p> : <ReceiptForm products={products.map(product => ({ id: product.id, sku: product.sku, name: product.name, baseUnit: product.baseUnit, active: product.active }))} initialReceivedAt={bangkokDateTimeLocal()} />}
  </section>;
}
