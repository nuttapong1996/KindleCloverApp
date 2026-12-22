import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { requireUser } from "../../../auth";
import { catalog } from "../../../catalog";

export default async function VarietiesPage() {
  await requireUser();
  const rows = await catalog().varieties.list();
  return <CatalogScreen title="ชนิดผักและสายพันธุ์" addLabel="เพิ่มสายพันธุ์" endpoint="/api/varieties" rows={rows}
    defaults={{ cropName: "", varietyName: "", harvestDays: "" }}
    fields={[
      { key: "cropName", label: "ชื่อพืช", type: "text", required: true, maxLength: 120 },
      { key: "varietyName", label: "ชื่อสายพันธุ์", type: "text", required: true, maxLength: 120 },
      { key: "harvestDays", label: "จำนวนวันจนเก็บเกี่ยว", type: "integer", required: true, hint: "นับจากวันเพาะจริง" },
    ]}
    columns={[
      { key: "cropName", label: "ชื่อพืช" }, { key: "varietyName", label: "สายพันธุ์" }, { key: "harvestDays", label: "อายุเก็บเกี่ยว (วัน)" },
    ]} />;
}
