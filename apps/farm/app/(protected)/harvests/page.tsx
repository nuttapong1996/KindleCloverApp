import { CatalogScreen } from "@kindle-clover/ui/catalog";
import { bangkokDate, formatThaiDate } from "@kindle-clover/shared/dates";
import { formatDecimal } from "@kindle-clover/shared";
import { requireUser } from "../../../auth";
import { cycles } from "../../../cycles";
import { harvests } from "../../../harvests";
export default async function HarvestsPage() {
  await requireUser();
  const [rows, rounds, summary] = await Promise.all([harvests().list(), cycles().list(), harvests().summary()]);
  const open = rounds.filter(round => round.sownOn && !round.closedOn);
  return <>
    <CatalogScreen title="เก็บเกี่ยว" endpoint="/api/harvests" addLabel="บันทึกผลผลิต" rows={rows} createOnly idempotentCreate
      relatedLinks={[{ href: "/cycles", label: "รอบปลูก" }, { href: "/costs", label: "ต้นทุน" }]}
      unavailable={!open.length ? "ต้องมีรอบปลูกที่เพาะจริงและยังไม่ปิดรอบ" : undefined}
      defaults={{ cycleId: "", onDate: bangkokDate(), usableKg: "", lostKg: "0" }}
      fields={[
        { key: "cycleId", label: "รอบปลูก", type: "select", required: true, options: open.map(r => ({ value: r.id, label: `${r.plotCode} · ${r.varietyLabel} · ${r.plannedOn}` })) },
        { key: "onDate", label: "วันที่", type: "date", required: true },
        { key: "usableKg", label: "น้ำหนักใช้ได้ (กก.)", type: "decimal", required: true },
        { key: "lostKg", label: "น้ำหนักเสียหาย (กก.)", type: "decimal", required: true },
      ]}
      columns={[{ key: "onDate", label: "วันที่", type: "date" }, { key: "cycleLabel", label: "รอบปลูก" }, { key: "usableKg", label: "ใช้ได้ (กก.)" }, { key: "lostKg", label: "เสียหาย (กก.)" }, { key: "createdBy", label: "ผู้บันทึก" }]} />
    <section className="catalog-list mt-6"><h2 className="p-4">ต้นทุนและผลผลิตแยกรอบ</h2>
      <table className="catalog-table"><thead><tr><th>รอบปลูก</th><th>ต้นทุน</th><th>ใช้ได้ (กก.)</th><th>เสียหาย (กก.)</th><th>บาท/กก.</th><th>สถานะ</th></tr></thead><tbody>{summary.map(row => <tr key={row.id}><td data-label="รอบปลูก">{row.label}</td><td data-label="ต้นทุน">฿{formatDecimal(row.totalCost, 2)}</td><td data-label="ใช้ได้">{row.usableKg}</td><td data-label="เสียหาย">{row.lostKg}</td><td data-label="บาท/กก.">{row.costPerKg === null ? "—" : formatDecimal(row.costPerKg, 6)}</td><td data-label="สถานะ">{row.closedOn ? `ปิด ${formatThaiDate(row.closedOn)}` : "ต้นทุนชั่วคราว"}</td></tr>)}</tbody></table>
    </section>
  </>;
}
