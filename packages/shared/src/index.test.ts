import assert from "node:assert/strict";
import test from "node:test";
import { applications, BUSINESS_CURRENCY, BUSINESS_TIME_ZONE } from "./index.ts";

test("business configuration is shared by Farm and POS", () => {
  assert.deepEqual(Object.keys(applications), ["farm", "pos"]);
  assert.equal(BUSINESS_TIME_ZONE, "Asia/Bangkok");
  assert.equal(BUSINESS_CURRENCY, "THB");
});
