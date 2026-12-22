import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { requireUser } from "../../../auth";
import { sales } from "../../../sales";
export default async function ChannelsPage() {
  await requireUser();
  return <CatalogScreen title="ช่องทางขาย" endpoint="/api/channels" addLabel="เพิ่มช่องทางขาย" rows={await sales().channels.list()}
    defaults={{ name: "", feeType: "", feeRate: "", active: true }}
    fields={[{ key: "name", label: "ชื่อช่องทาง", type: "text", required: true }, { key: "feeType", label: "ประเภทค่าธรรมเนียม", type: "select", options: [{ value: "", label: "ไม่มี" }, { value: "PERCENT", label: "เปอร์เซ็นต์" }, { value: "FIXED", label: "จำนวนบาท" }] }, { key: "feeRate", label: "อัตราค่าธรรมเนียม", type: "decimal", hint: "เว้นว่างเมื่อไม่มีค่าธรรมเนียม" }, { key: "active", label: "เปิดใช้งาน", type: "checkbox" }]}
    columns={[{ key: "name", label: "ชื่อช่องทาง" }, { key: "feeType", label: "ประเภท", values: { PERCENT: "%", FIXED: "บาท" } }, { key: "feeRate", label: "อัตรา" }, { key: "active", label: "สถานะ", type: "status", values: { true: "เปิด", false: "ปิด" } }]} />;
}
