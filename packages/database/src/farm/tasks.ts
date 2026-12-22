import { catalogIdSchema, createTaskSchema, taskSchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { bangkokDateTimeLocal, dateOnly } from "@kindle-clover/shared/dates";
import { Prisma, type PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "../catalog/common.ts";

const include = { cycle: { include: { variety: true, plot: true } }, assignee: { select: { displayName: true } } } as const;
type Row = Prisma.FarmTaskGetPayload<{ include: typeof include }>;
function dto(row: Row) {
  return { id: row.id, title: row.title, cycleId: row.cycleId, assigneeId: row.assigneeId,
    cycleLabel: row.cycle ? `${row.cycle.plot.code} · ${row.cycle.variety.varietyName}` : null, assignee: row.assignee?.displayName ?? null,
    dueLocal: bangkokDateTimeLocal(row.dueAt), dueAt: row.dueAt.toISOString(), done: !!row.doneAt, doneAt: row.doneAt?.toISOString() ?? null };
}
async function checkReferences(tx: Prisma.TransactionClient, cycleId: string | null, assigneeId: string | null, previousAssignee?: string | null) {
  if (cycleId) {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM farm.cycles WHERE id = ${cycleId}::uuid FOR UPDATE`;
    if (!rows.length) throw new CatalogError(404, "ไม่พบรอบปลูก");
  }
  if (assigneeId && assigneeId !== previousAssignee && !await tx.user.findFirst({ where: { id: assigneeId, active: true } })) throw new CatalogError(400, "ผู้รับผิดชอบไม่พร้อมใช้งาน");
}
async function schedule(tx: Prisma.TransactionClient, row: Row) {
  if (!row.doneAt) await tx.farmNotification.upsert({ where: { taskId_dueAt_channel: { taskId: row.id, dueAt: row.dueAt, channel: "DISCORD" } },
    create: { taskId: row.id, dueAt: row.dueAt, channel: "DISCORD" }, update: {} });
}
function replay(row: Row, data: object) {
  const result = dto(row);
  if (Object.entries(data).some(([key, value]) => result[key as keyof typeof result] !== value)) throw new CatalogError(409, "รหัสคำขอนี้ถูกใช้กับงานอื่นหรืองานมีการแก้ไขแล้ว");
  return result;
}
export function farmTasks(db: PrismaClient, now = () => new Date()) {
  return {
    async assignees() { return db.user.findMany({ select: { id: true, displayName: true, active: true }, orderBy: { displayName: "asc" } }); },
    async list(month?: string) {
      let where: Prisma.FarmTaskWhereInput = {};
      if (month !== undefined) {
        if (!/^\d{4}-\d{2}$/.test(month)) throw new CatalogError(400, "เดือนระบุไม่ถูกต้อง");
        try {
          const start = dateOnly(`${month}-01`);
          const end = new Date(start);
          end.setUTCMonth(end.getUTCMonth() + 1);
          const offset = 7 * 60 * 60 * 1000;
          where = { dueAt: { gte: new Date(start.getTime() - offset), lt: new Date(end.getTime() - offset) } };
        } catch { throw new CatalogError(400, "เดือนระบุไม่ถูกต้อง"); }
      }
      return (await db.farmTask.findMany({ where, include, orderBy: [{ dueAt: "asc" }, { id: "asc" }] })).map(dto);
    },
    async create(input: unknown) {
      const { requestId, ...data } = parseCatalogInput(createTaskSchema, input);
      const prior = await db.farmTask.findUnique({ where: { id: requestId }, include });
      if (prior) return replay(prior, data);
      return catalogWrite(async () => {
        try {
          return await db.$transaction(async tx => {
            await checkReferences(tx, data.cycleId, data.assigneeId);
            const row = await tx.farmTask.create({ data: { id: requestId, title: data.title, cycleId: data.cycleId, assigneeId: data.assigneeId,
              dueAt: new Date(`${data.dueLocal}:00+07:00`), doneAt: data.done ? now() : null }, include });
            await schedule(tx, row);
            return dto(row);
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const existing = await db.farmTask.findUnique({ where: { id: requestId }, include });
            if (existing) return replay(existing, data);
          }
          throw error;
        }
      }, "งานถูกบันทึกแล้ว");
    },
    async update(id: string, input: unknown) {
      const taskId = parseCatalogInput(catalogIdSchema, id);
      const data = parseCatalogInput(taskSchema, input);
      return catalogWrite(() => db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM farm.tasks WHERE id = ${taskId}::uuid FOR UPDATE`;
        const previous = await tx.farmTask.findUnique({ where: { id: taskId }, include });
        if (!previous) throw new CatalogError(404, "ไม่พบงาน");
        // Completed tasks preserve their recorded history.
        if (previous.doneAt) return replay(previous, data);
        await checkReferences(tx, data.cycleId, data.assigneeId, previous.assigneeId);
        const dueAt = data.dueLocal === bangkokDateTimeLocal(previous.dueAt) ? previous.dueAt : new Date(`${data.dueLocal}:00+07:00`);
        const row = await tx.farmTask.update({ where: { id: taskId }, data: { title: data.title, cycleId: data.cycleId, assigneeId: data.assigneeId, dueAt, doneAt: data.done ? now() : null }, include });
        await schedule(tx, row);
        return dto(row);
      }), "งานถูกบันทึกแล้ว");
    },
  };
}
