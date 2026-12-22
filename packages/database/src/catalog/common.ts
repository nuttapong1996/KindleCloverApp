import type { ZodType } from "zod";
import { CatalogError } from "@kindle-clover/shared/catalog";
import { Prisma } from "../generated/client.ts";

export function parseCatalogInput<T>(schema: ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    if (typeof issue.path[0] === "string" && !fields[issue.path[0]]) fields[issue.path[0]] = issue.message;
  }
  throw new CatalogError(400, "กรุณาตรวจสอบข้อมูลที่กรอก", fields);
}

export async function catalogWrite<T>(operation: () => Promise<T>, duplicateMessage: string): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new CatalogError(409, duplicateMessage);
      if (error.code === "P2025") throw new CatalogError(404, "ไม่พบรายการนี้");
      if (error.code === "P2003") throw new CatalogError(409, "ข้อมูลที่อ้างอิงไม่สามารถใช้งานได้");
      if (error.code === "P2034") throw new CatalogError(409, "ข้อมูลถูกแก้ไขพร้อมกัน กรุณาลองใหม่");
    }
    throw error;
  }
}
