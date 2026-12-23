import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { bangkokDate } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../auth";
import { logs } from "../../../logs";
import { cycles } from "../../../cycles";
const categories = { MATERIAL: "วัสดุ", WATER: "น้ำ", ELECTRICITY: "ไฟ", TRANSPORT: "ขนส่ง" };
export default async function CostsPage() {
  await requireUser();
  const [rows, rounds, transferred] = await Promise.all([logs().costs.list(), cycles().list(), logs().costs.transferredCycleIds()]);
  const locked = new Set(transferred);
  const availableRounds = rounds.filter(round => !locked.has(round.id));
  return <CatalogScreen title="ต้นทุนรอบปลูก" endpoint="/api/costs" addLabel="บันทึกต้นทุน" rows={rows} createOnly idempotentCreate
    unavailable={rounds.length === 0 ? "สร้างรอบปลูกก่อนบันทึกต้นทุน" : availableRounds.length === 0 ? "ต้นทุนทุกรอบถูกสรุปหลังโอนผลผลิตไป POS แล้ว" : undefined}
    relatedLinks={[{ href: "/cycles", label: "รอบปลูก" }, { href: "/activities", label: "กิจกรรม" }]}
    defaults={{ cycleId: "", onDate: bangkokDate(), category: "MATERIAL", amountThb: "", note: "" }}
    fields={[
      { key: "cycleId", label: "รอบปลูก", type: "select", required: true, options: availableRounds.map(r => ({ value: r.id, label: `${r.plotCode} · ${r.varietyLabel} · ${r.plannedOn}` })) },
      { key: "onDate", label: "วันที่", type: "date", required: true }, { key: "category", label: "หมวดต้นทุน", type: "select", required: true, options: Object.entries(categories).map(([value, label]) => ({ value, label })) },
      { key: "amountThb", label: "จำนวนเงิน (บาท)", type: "decimal", required: true }, { key: "note", label: "หมายเหตุ", type: "text" },
    ]}
    columns={[{ key: "onDate", label: "วันที่", type: "date" }, { key: "cycleLabel", label: "รอบปลูก" }, { key: "category", label: "หมวด", values: categories }, { key: "amountThb", label: "ต้นทุน", type: "price" }, { key: "note", label: "หมายเหตุ" }, { key: "createdBy", label: "ผู้บันทึก" }]} />;
}
