import { createHash } from "node:crypto";
import { catalogIdSchema, createCycleSchema, cycleSchema, type CycleInput } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { addCalendarDays, bangkokDate, calendarDaysBetween, dateOnly, dateString } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";

const cycleInclude = { variety: { select: { cropName: true, varietyName: true } }, plot: { select: { code: true, method: true } } } as const;
type CycleRow = Prisma.CycleGetPayload<{ include: typeof cycleInclude }>;
const optionalDate = (date: Date | null) => date ? dateString(date) : null;

function expectedDate(base: string, days: number) {
  try { return addCalendarDays(base, days); }
  catch { throw new CatalogError(400, "ไม่สามารถคำนวณวันเก็บเกี่ยวจากจำนวนวันของสายพันธุ์ได้", { varietyId: "ตรวจสอบจำนวนวันจนเก็บเกี่ยว" }); }
}

function cycleDto(cycle: CycleRow, today: string) {
  const plannedOn = dateString(cycle.plannedOn);
  const sownOn = optionalDate(cycle.sownOn);
  const transplantedOn = optionalDate(cycle.transplantedOn);
  const closedOn = optionalDate(cycle.closedOn);
  let expectedHarvestOn = optionalDate(cycle.expectedHarvestOn);
  if (!expectedHarvestOn) {
    try { expectedHarvestOn = addCalendarDays(sownOn ?? plannedOn, cycle.harvestDays); }
    catch { /* A legacy out-of-range estimate can be corrected through the edit form. */ }
  }
  return {
    id: cycle.id, varietyId: cycle.varietyId, plotId: cycle.plotId,
    varietyLabel: `${cycle.variety.cropName} · ${cycle.variety.varietyName}`, plotCode: cycle.plot.code, plotMethod: cycle.plot.method,
    plannedOn, sownOn, transplantedOn, closedOn, expectedHarvestOn,
    expectedHarvestOverride: cycle.expectedHarvestManual ? optionalDate(cycle.expectedHarvestOn) : null,
    harvestDays: cycle.harvestDays,
    ageDays: sownOn ? Math.max(0, calendarDaysBetween(sownOn, closedOn ?? today)) : null,
    status: closedOn ? "CLOSED" : sownOn ? "GROWING" : "PLANNED",
  };
}

function validateDates(data: CycleInput, today: string, harvestDays: number) {
  const base = data.sownOn ?? data.plannedOn;
  const fields: Record<string, string> = {};
  if (data.sownOn && data.sownOn > today) fields.sownOn = "วันเพาะจริงต้องไม่อยู่ในอนาคต";
  if (data.transplantedOn && (!data.sownOn || data.transplantedOn < data.sownOn || data.transplantedOn > today)) {
    fields.transplantedOn = "วันย้ายปลูกต้องอยู่ตั้งแต่วันเพาะจริงถึงวันนี้";
  }
  if (data.closedOn && (!data.sownOn || data.closedOn < (data.transplantedOn ?? data.sownOn) || data.closedOn > today)) {
    fields.closedOn = "วันปิดรอบต้องอยู่หลังวันเพาะหรือวันย้ายปลูก และไม่อยู่ในอนาคต";
  }
  if (data.expectedHarvestOverride && data.expectedHarvestOverride < base) fields.expectedHarvestOverride = "วันเก็บเกี่ยวต้องไม่ก่อนวันเริ่มปลูก";
  if (Object.keys(fields).length) throw new CatalogError(400, "ตรวจสอบลำดับวันของรอบปลูก", fields);
  const expected = data.expectedHarvestOverride ?? expectedDate(base, harvestDays);
  return {
    plannedOn: dateOnly(data.plannedOn), sownOn: data.sownOn ? dateOnly(data.sownOn) : null,
    transplantedOn: data.transplantedOn ? dateOnly(data.transplantedOn) : null,
    expectedHarvestOn: dateOnly(expected), expectedHarvestManual: data.expectedHarvestOverride !== null,
    closedOn: data.closedOn ? dateOnly(data.closedOn) : null,
  };
}

async function lockPlot(tx: Prisma.TransactionClient, plotId: string) {
  const [plot] = await tx.$queryRaw<{ active: boolean }[]>`SELECT active FROM farm.plots WHERE id = ${plotId}::uuid FOR UPDATE`;
  return plot?.active ?? false;
}

function requireActivePlot(active: boolean) {
  if (!active) throw new CatalogError(409, "พื้นที่ปลูกไม่พร้อมใช้งาน", { plotId: "เลือกพื้นที่ปลูกที่เปิดใช้งาน" });
}

async function varietyDays(tx: Prisma.TransactionClient, varietyId: string) {
  const variety = await tx.variety.findUnique({ where: { id: varietyId }, select: { harvestDays: true } });
  if (!variety) throw new CatalogError(400, "ไม่พบสายพันธุ์", { varietyId: "เลือกสายพันธุ์ที่มีอยู่" });
  return variety.harvestDays;
}

function reuseCycle(cycle: CycleRow, hash: string, today: string) {
  if (cycle.requestHash !== hash) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับรอบปลูกอื่นแล้ว");
  return cycleDto(cycle, today);
}

export function farmCycles(db: PrismaClient, now: () => Date = () => new Date()) {
  return {
    async list() {
      const today = bangkokDate(now());
      const cycles = await db.cycle.findMany({ include: cycleInclude, orderBy: [{ closedOn: { sort: "asc", nulls: "first" } }, { plannedOn: "desc" }, { id: "asc" }] });
      return cycles.map(cycle => cycleDto(cycle, today));
    },
    async create(input: unknown) {
      const { requestId, ...data } = parseCatalogInput(createCycleSchema, input);
      const today = bangkokDate(now());
      const hash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
      const existing = await db.cycle.findUnique({ where: { requestId }, include: cycleInclude });
      if (existing) return reuseCycle(existing, hash, today);
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            const active = await lockPlot(tx, data.plotId);
            const original = await tx.cycle.findUnique({ where: { requestId }, include: cycleInclude });
            if (original) return reuseCycle(original, hash, today);
            requireActivePlot(active);
            const harvestDays = await varietyDays(tx, data.varietyId);
            const dates = validateDates(data, today, harvestDays);
            const cycle = await tx.cycle.create({ data: { varietyId: data.varietyId, plotId: data.plotId, harvestDays, requestId, requestHash: hash, ...dates }, include: cycleInclude });
            return cycleDto(cycle, today);
          });
        } catch (error) {
          // A simultaneous request can win the unique request_id insert first.
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const original = await db.cycle.findUnique({ where: { requestId }, include: cycleInclude });
            if (original) return reuseCycle(original, hash, today);
          }
          throw error;
        }
      }, "รอบปลูกถูกบันทึกแล้ว");
    },
    async update(id: string, input: unknown) {
      const cycleId = parseCatalogInput(catalogIdSchema, id);
      const data = parseCatalogInput(cycleSchema, input);
      const today = bangkokDate(now());
      return catalogWrite(() => db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM farm.cycles WHERE id = ${cycleId}::uuid FOR UPDATE`;
        const cycle = await tx.cycle.findUnique({ where: { id: cycleId }, include: cycleInclude });
        if (!cycle) throw new CatalogError(404, "ไม่พบรอบปลูก");
        if (cycle.closedOn) {
          const current = cycleDto(cycle, today);
          const same = Object.entries(data).every(([key, value]) => current[key as keyof CycleInput] === value);
          if (same) return current;
          throw new CatalogError(409, "รอบปลูกปิดแล้ว ไม่สามารถแก้ไขหรือเปิดรอบซ้ำได้");
        }
        const varietyChanged = cycle.varietyId !== data.varietyId;
        const plotChanged = cycle.plotId !== data.plotId;
        if (varietyChanged || plotChanged) {
          const records = await tx.activity.count({ where: { cycleId } }) + await tx.farmCost.count({ where: { cycleId } }) +
            await tx.harvest.count({ where: { cycleId } }) + await tx.farmTask.count({ where: { cycleId } });
          if (cycle.sownOn || records > 0) throw new CatalogError(409, "รอบปลูกที่เริ่มเพาะหรือมีประวัติแล้วไม่สามารถเปลี่ยนสายพันธุ์หรือพื้นที่ปลูกได้");
        }
        if (plotChanged) requireActivePlot(await lockPlot(tx, data.plotId));
        const harvestDays = varietyChanged ? await varietyDays(tx, data.varietyId) : cycle.harvestDays;
        const dates = validateDates(data, today, harvestDays);
        // Check harvest history before the database trigger to give a useful validation response.
        const conflictingHarvest = await tx.harvest.findFirst({ where: { cycleId, ...(dates.sownOn ? { OR: [
          { onDate: { lt: dates.transplantedOn ?? dates.sownOn } },
          ...(dates.closedOn ? [{ onDate: { gt: dates.closedOn } }] : []),
        ] } : {}) }, select: { id: true } });
        if (conflictingHarvest) throw new CatalogError(409, "วันของรอบปลูกขัดกับประวัติเก็บเกี่ยวที่บันทึกไว้");
        if (dates.closedOn) {
          const futureLogs = await tx.activity.count({ where: { cycleId, onDate: { gt: dates.closedOn } } })
            + await tx.farmCost.count({ where: { cycleId, onDate: { gt: dates.closedOn } } });
          if (futureLogs) throw new CatalogError(409, "วันปิดรอบขัดกับประวัติกิจกรรมหรือต้นทุน");
        }
        const updated = await tx.cycle.update({ where: { id: cycleId }, data: { varietyId: data.varietyId, plotId: data.plotId, harvestDays, ...dates }, include: cycleInclude });
        return cycleDto(updated, today);
      }), "รอบปลูกถูกบันทึกแล้ว");
    },
  };
}
