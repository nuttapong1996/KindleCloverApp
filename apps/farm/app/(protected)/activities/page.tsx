import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { bangkokDate } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../auth";
import { logs } from "../../../logs";
import { cycles } from "../../../cycles";
const kinds = { WATERING: "รดน้ำ", FERTILIZING: "ใส่ปุ๋ย", PH_EC: "วัด pH/EC", OTHER: "อื่น ๆ" };
export default async function ActivitiesPage() {
  await requireUser();
  const [rows, rounds] = await Promise.all([logs().activities.list(), cycles().list()]);
  return <CatalogScreen title="กิจกรรม" endpoint="/api/activities" addLabel="บันทึกกิจกรรม" rows={rows} createOnly idempotentCreate
    unavailable={rounds.length === 0 ? "สร้างรอบปลูกก่อนบันทึกกิจกรรม" : undefined}
    relatedLinks={[{ href: "/cycles", label: "รอบปลูก" }, { href: "/costs", label: "ต้นทุน" }]}
    defaults={{ cycleId: "", onDate: bangkokDate(), kind: "WATERING", ph: "", ecMsCm: "", fertilizerNote: "", note: "" }}
    fields={[
      { key: "cycleId", label: "รอบปลูก", type: "select", required: true, options: rounds.map(r => ({ value: r.id, label: `${r.plotCode} · ${r.varietyLabel} · ${r.plannedOn}` })) },
      { key: "onDate", label: "วันที่", type: "date", required: true },
      { key: "kind", label: "กิจกรรม", type: "select", required: true, options: Object.entries(kinds).map(([value, label]) => ({ value, label })) },
      { key: "ph", label: "pH", type: "decimal" }, { key: "ecMsCm", label: "EC (mS/cm)", type: "decimal" },
      { key: "fertilizerNote", label: "ปุ๋ย A/B (ระบุปริมาณและหน่วย)", type: "text" }, { key: "note", label: "หมายเหตุ", type: "text" },
    ]}
    columns={[{ key: "onDate", label: "วันที่", type: "date" }, { key: "cycleLabel", label: "รอบปลูก" }, { key: "kind", label: "กิจกรรม", values: kinds }, { key: "ph", label: "pH" }, { key: "ecMsCm", label: "EC (mS/cm)" }, { key: "fertilizerNote", label: "ปุ๋ย A/B" }, { key: "note", label: "หมายเหตุ" }, { key: "createdBy", label: "ผู้บันทึก" }]} />;
}
