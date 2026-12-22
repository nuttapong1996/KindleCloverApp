import assert from "node:assert/strict";
import test from "node:test";
import { emailSchema, requestIdSchema } from "./index.ts";

test("normalizes emails and rejects invalid addresses", () => {
  assert.equal(emailSchema.parse("  Demo@Example.test  "), "demo@example.test");
  assert.equal(emailSchema.safeParse("not-an-email").success, false);
});

test("validates request identifiers", () => {
  assert.equal(requestIdSchema.safeParse("c5bc03bc-95fe-42a5-af81-fd6f74f50077").success, true);
  assert.equal(requestIdSchema.safeParse("bad-id").success, false);
});
