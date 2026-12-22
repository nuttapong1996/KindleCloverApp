import assert from "node:assert/strict";
import { test } from "node:test";
import { addCalendarDays, bangkokDate, bangkokDateTimeLocal, calendarDaysBetween, dateOnly } from "./dates.ts";
import { formatDecimal } from "./index.ts";

test("calendar arithmetic uses Bangkok dates and crosses year and leap boundaries", () => {
  assert.equal(bangkokDate(new Date("2026-12-21T16:59:59Z")), "2026-12-21");
  assert.equal(bangkokDateTimeLocal(new Date("2026-12-21T17:00:00Z")), "2026-12-22T00:00");
  assert.equal(addCalendarDays("2026-12-21", 25), "2027-01-15");
  assert.equal(addCalendarDays("2028-02-28", 1), "2028-02-29");
  assert.equal(calendarDaysBetween("2026-12-21", "2027-01-15"), 25);
  assert.throws(() => dateOnly("2026-02-29"));
  assert.throws(() => dateOnly("0000-01-01"));
  assert.throws(() => addCalendarDays("9999-12-31", 1));
});

test("decimal display preserves significant fractional precision without floats", () => {
  assert.equal(formatDecimal("999999999999999999.123456", 2), "999,999,999,999,999,999.123456");
  assert.equal(formatDecimal("140.000000", 2), "140.00");
  assert.equal(formatDecimal("-5.125000"), "-5.125");
});
