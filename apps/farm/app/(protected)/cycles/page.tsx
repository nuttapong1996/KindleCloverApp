import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { bangkokDate } from "@kindle-clover/shared/dates";
import { requireUser } from "../../../auth";
import { catalog } from "../../../catalog";
import { cycles } from "../../../cycles";

export default async function CyclesPage() {
  await requireUser();
  const resources = catalog();
  const [rows, varieties, plots] = await Promise.all([cycles().list(), resources.varieties.list(), resources.plots.list()]);
  const activePlots = plots.filter(plot => plot.active);
  return <CatalogScreen title="รอบปลูก" addLabel="เพิ่มรอบปลูก" endpoint="/api/cycles" rows={rows} idempotentCreate readOnlyField="closedOn"
    relatedLinks={[{ href: "/harvests", label: "เก็บเกี่ยว" }, { href: "/tasks", label: "งาน" }, { href: "/activities", label: "กิจกรรม" }, { href: "/costs", label: "ต้นทุน" }, { href: "/more", label: "ข้อมูลการปลูก" }]}
    unavailable={!varieties.length || !activePlots.length ? "เพิ่มสายพันธุ์และพื้นที่ปลูกที่เปิดใช้งานก่อนสร้างรอบปลูก" : undefined}
    defaults={{ varietyId: "", plotId: "", plannedOn: bangkokDate(), sownOn: "", transplantedOn: "", expectedHarvestOverride: "", closedOn: "" }}
    fields={[
      { key: "varietyId", label: "สายพันธุ์", type: "select", required: true, options: varieties.map(variety => ({ value: variety.id, label: `${variety.cropName} · ${variety.varietyName} (${variety.harvestDays} วัน)` })) },
      { key: "plotId", label: "พื้นที่ปลูก", type: "select", required: true, options: plots.map(plot => ({ value: plot.id, label: `${plot.code}${plot.active ? "" : " (ปิดใช้งาน)"}` })) },
      { key: "plannedOn", label: "วันวางแผนปลูก", type: "date", required: true },
      { key: "sownOn", label: "วันเพาะจริง", type: "date", hint: "เว้นว่างหากยังไม่ได้เพาะ" },
      { key: "transplantedOn", label: "วันย้ายปลูก", type: "date" },
      { key: "expectedHarvestOverride", label: "วันเก็บเกี่ยวที่กำหนดเอง", type: "date", hint: "เว้นว่างให้ระบบคำนวณจากวันเพาะหรือวันวางแผน" },
      { key: "closedOn", label: "วันปิดรอบ", type: "date", hint: "ระบุเมื่อเสร็จสิ้นรอบปลูกแล้ว; หลังปิดรอบจะไม่สามารถแก้ไขได้" },
    ]}
    columns={[
      { key: "varietyLabel", label: "สายพันธุ์" }, { key: "plotCode", label: "พื้นที่" }, { key: "plannedOn", label: "วันวางแผน", type: "date" },
      { key: "sownOn", label: "วันเพาะ", type: "date" }, { key: "transplantedOn", label: "วันย้ายปลูก", type: "date" },
      { key: "ageDays", label: "อายุ (วัน)" }, { key: "expectedHarvestOn", label: "คาดว่าเก็บเกี่ยว", type: "date" },
      { key: "status", label: "สถานะ", values: { PLANNED: "วางแผน", GROWING: "กำลังปลูก", CLOSED: "ปิดรอบ" } },
    ]} />;
}
