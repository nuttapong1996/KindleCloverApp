import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { applicationManifest } from "../src/manifest.ts";
import { offlineDocument } from "../src/offline.ts";

const root = new URL("../../../", import.meta.url);

test("Farm and POS have independent Thai standalone manifests and correct PNG icons", async () => {
  const manifests = [applicationManifest("farm"), applicationManifest("pos")];
  assert.notEqual(manifests[0].id, manifests[1].id);
  assert.notEqual(manifests[0].theme_color, manifests[1].theme_color);
  for (const [index, app] of (["farm", "pos"] as const).entries()) {
    const manifest = manifests[index];
    assert.equal(manifest.lang, "th");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/");
    assert.ok(manifest.icons?.some(icon => icon.purpose === "maskable" && icon.sizes === "512x512"));
    for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]] as const) {
      const data = await readFile(new URL(`apps/${app}/public/pwa/${name}`, root));
      assert.equal(data.subarray(1, 4).toString(), "PNG");
      assert.equal(data.readUInt32BE(16), size);
      assert.equal(data.readUInt32BE(20), size);
    }
    assert.match(offlineDocument(app), /ไม่สามารถเชื่อมต่อได้/);
  }
  const farm = await readFile(new URL("apps/farm/public/pwa/icon-512.png", root));
  const pos = await readFile(new URL("apps/pos/public/pwa/icon-512.png", root));
  assert.notDeepEqual(farm, pos);
});

test("both worker routes use root scope and explicitly disable HTTP caching", async () => {
  for (const app of ["farm", "pos"] as const) {
    const worker = app === "farm" ? await import("../../../apps/farm/app/sw.js/route.ts") : await import("../../../apps/pos/app/sw.js/route.ts");
    const response = worker.GET();
    assert.equal(response.headers.get("service-worker-allowed"), "/");
    assert.match(response.headers.get("content-type")!, /application\/javascript/);
    assert.match(response.headers.get("cache-control")!, /no-store/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.match(await response.text(), new RegExp(`kindle-clover-${app}-static-`));
  }
});
