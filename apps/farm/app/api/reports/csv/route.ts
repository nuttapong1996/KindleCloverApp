import { authenticatedResponse, CatalogError } from "@kindle-clover/shared/catalog";
import { csvDecimal, csvResponse } from "@kindle-clover/shared/csv";
import { reportRangeSchema } from "@kindle-clover/validation";
import { readAuthSettings } from "@kindle-clover/auth";
import { getCurrentUser } from "../../../../auth";
import { harvests } from "../../../../harvests";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return authenticatedResponse(request, { getUser: getCurrentUser, origin: () => readAuthSettings("farm").origin }, async () => {
    const params = new URL(request.url).searchParams;
    const all = !params.has("from") && !params.has("to");
    const result = reportRangeSchema.safeParse({ from: params.get("from"), to: params.get("to") });
    if (!all && !result.success) throw new CatalogError(400, "ช่วงวันที่ไม่ถูกต้อง");
    const range = result.success ? result.data : undefined;
    const rows = await harvests().summary(range);
    return csvResponse(`farm-report-${range ? range.from + "_" + range.to : "all"}.csv`,
      ["ตั้งแต่", "ถึง", "รหัสรอบปลูก", "รอบปลูก", "วันที่ปิดรอบ", "ผลผลิตใช้ได้ (kg)", "เสีย (kg)", "ต้นทุน (บาท)", "ต้นทุน/kg (บาท)"],
      rows.map(row => [range?.from ?? null, range?.to ?? null, row.id, row.label, row.closedOn,
        csvDecimal(row.usableKg), csvDecimal(row.lostKg), csvDecimal(row.totalCost), csvDecimal(row.costPerKg)]));
  });
}
