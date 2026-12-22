import { catalogIdSchema, plotSchema, varietySchema } from "@kindle-clover/validation";
import { CatalogError } from "@kindle-clover/shared/catalog";
import type { PrismaClient } from "../generated/client.ts";
import { catalogWrite, parseCatalogInput } from "./common.ts";

const varietySelect = { id: true, cropName: true, varietyName: true, harvestDays: true } as const;
const plotSelect = { id: true, code: true, method: true, active: true } as const;

export function farmCatalog(db: PrismaClient) {
  return {
    varieties: {
      list: () => db.variety.findMany({ select: varietySelect, orderBy: [{ cropName: "asc" }, { varietyName: "asc" }] }),
      create(input: unknown) {
        const data = parseCatalogInput(varietySchema, input);
        return catalogWrite(() => db.variety.create({ data, select: varietySelect }), "ชื่อพืชและสายพันธุ์นี้มีอยู่แล้ว");
      },
      update(id: string, input: unknown) {
        const varietyId = parseCatalogInput(catalogIdSchema, id);
        const data = parseCatalogInput(varietySchema, input);
        return catalogWrite(() => db.variety.update({ where: { id: varietyId }, data, select: varietySelect }), "ชื่อพืชและสายพันธุ์นี้มีอยู่แล้ว");
      },
    },
    plots: {
      list: () => db.plot.findMany({ select: plotSelect, orderBy: [{ active: "desc" }, { code: "asc" }] }),
      create(input: unknown) {
        const data = parseCatalogInput(plotSchema, input);
        return catalogWrite(() => db.plot.create({ data, select: plotSelect }), "รหัสพื้นที่ปลูกนี้มีอยู่แล้ว");
      },
      update(id: string, input: unknown) {
        const plotId = parseCatalogInput(catalogIdSchema, id);
        const data = parseCatalogInput(plotSchema, input);
        return catalogWrite(() => db.$transaction(async tx => {
          // Lock the plot before checking cycle history; cycle creation will use this same lock.
          const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM farm.plots WHERE id = ${plotId}::uuid FOR UPDATE`;
          if (!rows.length) throw new CatalogError(404, "ไม่พบพื้นที่ปลูก");
          const plot = await tx.plot.findUniqueOrThrow({ where: { id: plotId } });
          if (plot.method !== data.method && await tx.cycle.count({ where: { plotId } }) > 0) {
            throw new CatalogError(409, "พื้นที่ปลูกที่มีประวัติรอบปลูกไม่สามารถเปลี่ยนวิธีปลูกได้");
          }
          return tx.plot.update({ where: { id: plotId }, data, select: plotSelect });
        }), "รหัสพื้นที่ปลูกนี้มีอยู่แล้ว");
      },
    },
  };
}
