import { catalogIdSchema, harvestSchema, reportRangeSchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { bangkokDate, dateOnly, dateString } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";

const include = { cycle: { include: { variety: true, plot: true } }, createdBy: { select: { displayName: true } } } as const;
type Row = Prisma.HarvestGetPayload<{ include: typeof include }>;
function dto(row: Row) {
  return { id: row.id, cycleId: row.cycleId, onDate: dateString(row.onDate),
    cycleLabel: `${row.cycle.plot.code} · ${row.cycle.variety.varietyName} · ${dateString(row.cycle.plannedOn)}`,
    usableKg: row.usableKg.toFixed(), lostKg: row.lostKg.toFixed(), createdBy: row.createdBy.displayName };
}
function replay(row: Row, data: object) {
  const result = dto(row);
  if (Object.entries(data).some(([key, value]) => result[key as keyof typeof result] !== value)) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับผลผลิตอื่นแล้ว");
  return result;
}
const Decimal = Prisma.Decimal.clone({ precision: 50, rounding: Prisma.Decimal.ROUND_HALF_UP });
export function farmHarvests(db: PrismaClient, now = () => new Date()) {
  return {
    async list() {
      return (await db.harvest.findMany({ include, orderBy: [{ onDate: "desc" }, { createdAt: "desc" }, { id: "asc" }] })).map(dto);
    },
    async summary(input?: unknown) {
      const range = input === undefined ? undefined : parseCatalogInput(reportRangeSchema, input);
      const onDate = range ? { gte: dateOnly(range.from), lte: dateOnly(range.to) } : undefined;
      const cycles = await db.cycle.findMany({ include: { variety: true, plot: true }, orderBy: [{ plannedOn: "desc" }, { id: "asc" }] });
      const [costs, harvests] = await Promise.all([
        db.farmCost.groupBy({ by: ["cycleId"], where: { onDate }, _sum: { amountThb: true } }),
        db.harvest.groupBy({ by: ["cycleId"], where: { onDate }, _sum: { usableKg: true, lostKg: true } }),
      ]);
      const costByCycle = new Map(costs.map(row => [row.cycleId, row._sum.amountThb]));
      const harvestByCycle = new Map(harvests.map(row => [row.cycleId, row._sum]));
      return cycles.map(cycle => {
        const total = new Decimal(costByCycle.get(cycle.id) ?? 0);
        const harvest = harvestByCycle.get(cycle.id);
        const usable = new Decimal(harvest?.usableKg ?? 0);
        return { id: cycle.id, label: `${cycle.plot.code} · ${cycle.variety.varietyName} · ${dateString(cycle.plannedOn)}`,
          closedOn: cycle.closedOn ? dateString(cycle.closedOn) : null, totalCost: total.toFixed(2), usableKg: usable.toFixed(),
          lostKg: new Decimal(harvest?.lostKg ?? 0).toFixed(), costPerKg: usable.isZero() ? null : total.div(usable).toFixed(6) };
      });
    },
    async create(input: unknown, actor: string) {
      const { requestId, ...data } = parseCatalogInput(harvestSchema, input);
      const createdById = parseCatalogInput(catalogIdSchema, actor);
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            const prior = await tx.harvest.findUnique({ where: { requestId }, include });
            if (prior) return replay(prior, data);
            await tx.$queryRaw`SELECT id FROM farm.cycles WHERE id = ${data.cycleId}::uuid FOR UPDATE`;
            const existing = await tx.harvest.findUnique({ where: { requestId }, include });
            if (existing) return replay(existing, data);
            const cycle = await tx.cycle.findUnique({ where: { id: data.cycleId } });
            if (!cycle) throw new CatalogError(404, "ไม่พบรอบปลูก");
            if (cycle.closedOn) throw new CatalogError(409, "รอบปลูกปิดแล้ว");
            if (!cycle.sownOn || data.onDate < dateString(cycle.transplantedOn ?? cycle.sownOn) || data.onDate > bangkokDate(now())) {
              throw new CatalogError(400, "วันเก็บเกี่ยวต้องอยู่ตั้งแต่วันเพาะหรือย้ายปลูกถึงวันนี้");
            }
            return dto(await tx.harvest.create({ data: { ...data, onDate: dateOnly(data.onDate), requestId, createdById }, include }));
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const existing = await db.harvest.findUnique({ where: { requestId }, include });
            if (existing) return replay(existing, data);
          }
          throw error;
        }
      }, "ผลผลิตถูกบันทึกแล้ว");
    },
  };
}
