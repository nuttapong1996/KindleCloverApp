import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { requireUser } from "../../../auth";
import { catalog } from "../../../catalog";

export default async function PlotsPage() {
  await requireUser();
  const rows = await catalog().plots.list();
  return <CatalogScreen title="พื้นที่ปลูก" addLabel="เพิ่มพื้นที่" endpoint="/api/plots" rows={rows}
    defaults={{ code: "", method: "SOIL", active: true }}
    fields={[
      { key: "code", label: "รหัสพื้นที่ปลูก", type: "text", required: true, maxLength: 64 },
      { key: "method", label: "วิธีปลูก", type: "select", required: true, options: [{ value: "SOIL", label: "แปลงดิน" }, { value: "HYDRO", label: "ไฮโดรโปนิกส์" }] },
      { key: "active", label: "เปิดใช้งาน", type: "checkbox", hint: "พื้นที่ปิดใช้งานจะไม่ใช้สร้างรอบปลูกใหม่" },
    ]}
    columns={[
      { key: "code", label: "รหัสพื้นที่" }, { key: "method", label: "วิธีปลูก", values: { SOIL: "แปลงดิน", HYDRO: "ไฮโดรโปนิกส์" } },
      { key: "active", label: "สถานะ", type: "status", values: { true: "เปิดใช้งาน", false: "ปิดใช้งาน" } },
    ]} />;
}
