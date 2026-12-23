import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
export const requestIdSchema = z.uuid();
export * from "./catalog.ts";
export * from "./cycles.ts";
export * from "./inventory.ts";
export * from "./operations.ts";
export * from "./finances.ts";
export * from "./bakery.ts";
