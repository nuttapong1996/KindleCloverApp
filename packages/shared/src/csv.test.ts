import assert from "node:assert/strict";
import { test } from "node:test";
import { csvResponse, csvDecimal } from "./csv.ts";
import { authenticatedResponse, CatalogError } from "./catalog.ts";

test("CSV uses UTF-8 BOM, CRLF, quotes, neutralizes formulas, and retains exact signed decimals", async () => {
  const response = csvResponse("report.csv", ["ชื่อ", "ยอด", "หมายเหตุ"], [
    ['ผัก, "สด"\nวันนี้', csvDecimal("-123.456789"), " =HYPERLINK(A1)"],
    ["@SUM(A1)", csvDecimal("0.000001"), null],
    ["\tunsafe", null, "+CMD"],
  ]);
  assert.equal(response.headers.get("Content-Type"), "text/csv; charset=utf-8");
  assert.equal(response.headers.get("Content-Disposition"), 'attachment; filename="report.csv"');
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [239, 187, 191]);
  assert.equal(new TextDecoder().decode(bytes), '"ชื่อ","ยอด","หมายเหตุ"\r\n"ผัก, ""สด""\nวันนี้",-123.456789,"\' =HYPERLINK(A1)"\r\n"\'@SUM(A1)",0.000001,\r\n"\'\tunsafe",,"\'+CMD"\r\n');
  assert.throws(() => csvResponse("report.csv", ["invalid"], [[csvDecimal("=1")]]));
});

test("Authenticated CSV download preserves authorization, response headers and errors", async () => {
  const request = new Request("http://localhost/api/reports/csv");
  const deny = { getUser: async () => null, origin: () => "http://localhost" };
  const allow = { ...deny, getUser: async () => ({ id: "fixture" }) };
  let calls = 0;
  const report = async () => { calls++; return csvResponse("report.csv", ["value"], []); };
  assert.equal((await authenticatedResponse(request, deny, report)).status, 401);
  assert.equal(calls, 0);
  assert.equal((await authenticatedResponse(request, allow, report)).headers.get("content-type"), "text/csv; charset=utf-8");
  assert.equal(calls, 1);
  const invalid = await authenticatedResponse(request, allow, async () => { throw new CatalogError(400, "Invalid range"); });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.get("cache-control"), "private, no-store");
});
