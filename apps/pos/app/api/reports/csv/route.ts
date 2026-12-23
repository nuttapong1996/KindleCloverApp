import { authenticatedResponse } from "@kindle-clover/shared/catalog";
import { csvDecimal, csvResponse } from "@kindle-clover/shared/csv";
import { finances } from "../../../../finances";
import { inventoryAuth } from "../../../../inventory";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return authenticatedResponse(request, inventoryAuth, async () => {
    const params = new URL(request.url).searchParams;
    const report = await finances().report({ from: params.get("from"), to: params.get("to") });
    const period = [report.from, report.to];
    const number = csvDecimal;
    return csvResponse(`pos-report-${report.from}_${report.to}.csv`,
      ["ตั้งแต่", "ถึง", "ประเภท", "รายการ", "ยอดขายสุทธิ", "ต้นทุนขาย", "กำไรขั้นต้น", "ค่าธรรมเนียม", "รายรับอื่น", "รายจ่ายอื่น", "ผลต่างสต๊อก / ผลิตเสียทั้งหมด", "กำไร"],
      [
        [...period, "สรุป", "รวม", number(report.netSales), number(report.cogs), number(report.grossProfit), number(report.fees), number(report.income), number(report.expense), number(report.stockLoss), number(report.profit)],
        ...report.categories.map(row => [...period, "หมวดสินค้า", row.name, number(row.sales), number(row.cogs), null, null, null, null, null, null]),
        ...report.channels.map(row => [...period, "ช่องทางขาย", row.name, number(row.sales), null, null, number(row.fees), null, null, null, null]),
        ...report.cashCategories.map(row => [...period, "รายรับรายจ่ายอื่น", row.name, null, null, null, null, number(row.income), number(row.expense), null, null]),
      ]);
  });
}
