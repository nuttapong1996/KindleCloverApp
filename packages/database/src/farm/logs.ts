import { activitySchema, farmCostSchema, catalogIdSchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { bangkokDate, dateOnly, dateString } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";

const include = { cycle: { include: { variety: true, plot: true } }, createdBy: { select: { displayName: true } } } as const;
type Activity = Prisma.ActivityGetPayload<{ include: typeof include }>;
type Cost = Prisma.FarmCostGetPayload<{ include: typeof include }>;
function common(row: Activity | Cost) {
  return { id: row.id, cycleId: row.cycleId, onDate: dateString(row.onDate), note: row.note,
    cycleLabel: `${row.cycle.plot.code} · ${row.cycle.variety.varietyName} · ${dateString(row.cycle.plannedOn)}`, createdBy: row.createdBy.displayName };
}
function activityDto(row: Activity) {
  return { ...common(row), kind: row.kind, ph: row.ph?.toFixed() ?? null, ecMsCm: row.ecMsCm?.toFixed() ?? null, fertilizerNote: row.fertilizerNote };
}
function costDto(row: Cost) {
  return { ...common(row), category: row.category, amountThb: row.amountThb.toFixed() };
}
function replay<T extends object>(row: T, input: object): T {
  if (Object.entries(input).some(([key, value]) => row[key as keyof T] !== value)) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับข้อมูลอื่นแล้ว");
  return row;
}
async function checkCycle(tx: Prisma.TransactionClient, cycleId: string, onDate: string, today: string) {
  await tx.$queryRaw`SELECT id FROM farm.cycles WHERE id = ${cycleId}::uuid FOR UPDATE`;
  const cycle = await tx.cycle.findUnique({ where: { id: cycleId } });
  if (!cycle) throw new CatalogError(404, "ไม่พบรอบปลูก");
  if (onDate > today) throw new CatalogError(400, "วันที่บันทึกต้องไม่อยู่ในอนาคต");
  if (cycle.closedOn && onDate > dateString(cycle.closedOn)) throw new CatalogError(409, "วันที่รายการต้องไม่หลังวันปิดรอบ");
}
export function farmLogs(db: PrismaClient, now = () => new Date()) {
  return {
    activities: {
      async list() { return (await db.activity.findMany({ include, orderBy: [{ onDate: "desc" }, { createdAt: "desc" }] })).map(activityDto); },
      async create(input: unknown, actor: string) {
        const { requestId, ...data } = parseCatalogInput(activitySchema, input);
        const createdById = parseCatalogInput(catalogIdSchema, actor);
        return catalogWrite(async () => {
          try {
            return await db.$transaction(async tx => {
              const previous = await tx.activity.findUnique({ where: { requestId }, include });
              if (previous) return replay(activityDto(previous), data);
              await checkCycle(tx, data.cycleId, data.onDate, bangkokDate(now()));
              const original = await tx.activity.findUnique({ where: { requestId }, include });
              if (original) return replay(activityDto(original), data);
              return activityDto(await tx.activity.create({ data: { ...data, onDate: dateOnly(data.onDate), requestId, createdById }, include }));
            });
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
              const original = await db.activity.findUnique({ where: { requestId }, include });
              if (original) return replay(activityDto(original), data);
            }
            throw error;
          }
        }, "กิจกรรมถูกบันทึกแล้ว");
      },
    },
    costs: {
      async transferredCycleIds() {
        const rows = await db.$queryRaw<{ cycle_id: string }[]>`SELECT cycle_id FROM farm.transferred_cycles`;
        return rows.map(row => row.cycle_id);
      },
      async list() { return (await db.farmCost.findMany({ include, orderBy: [{ onDate: "desc" }, { createdAt: "desc" }] })).map(costDto); },
      async create(input: unknown, actor: string) {
        const { requestId, ...data } = parseCatalogInput(farmCostSchema, input);
        const createdById = parseCatalogInput(catalogIdSchema, actor);
        return catalogWrite(async () => {
          try {
            return await db.$transaction(async tx => {
              const previous = await tx.farmCost.findUnique({ where: { requestId }, include });
              if (previous) return replay(costDto(previous), data);
              await checkCycle(tx, data.cycleId, data.onDate, bangkokDate(now()));
              const original = await tx.farmCost.findUnique({ where: { requestId }, include });
              if (original) return replay(costDto(original), data);
              const [transfer] = await tx.$queryRaw<{ cycle_id: string }[]>`SELECT cycle_id FROM farm.transferred_cycles WHERE cycle_id = ${data.cycleId}::uuid`;
              if (transfer) throw new CatalogError(409, "รอบนี้โอนผลผลิตแล้ว ต้นทุนถูกสรุปเรียบร้อย");
              return costDto(await tx.farmCost.create({ data: { ...data, onDate: dateOnly(data.onDate), requestId, createdById }, include }));
            });
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
              const original = await db.farmCost.findUnique({ where: { requestId }, include });
              if (original) return replay(costDto(original), data);
            }
            throw error;
          }
        }, "ต้นทุนถูกบันทึกแล้ว");
      },
    },
  };
}
