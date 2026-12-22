import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { serviceWorkerScript } from "../src/worker.ts";
import { offlineDocument } from "../src/offline.ts";
import { pwaAssets } from "../src/manifest.ts";

const origin = "https://farm.example.test";
const cacheName = "kindle-clover-farm-static-v1";

type FetchEvent = { request: Request; respondWith: (promise: Promise<Response>) => void };
type LifecycleEvent = { waitUntil: (promise: Promise<void>) => void };
type Listener = (event: never) => void;
type Network = (request: Request, init?: RequestInit) => Promise<Response>;

function makeResponse(url: string, body: string, options: { type?: string; cacheControl?: string; vary?: string; status?: number; redirected?: boolean } = {}) {
  const response = new Response(body, {
    status: options.status ?? 200,
    headers: { "Content-Type": options.type ?? "text/html", "Cache-Control": options.cacheControl ?? "public, max-age=0", "Vary": options.vary ?? "" },
  });
  Object.defineProperties(response, { url: { value: url }, type: { value: "basic" }, redirected: { value: options.redirected ?? false } });
  const clone = response.clone.bind(response);
  Object.defineProperty(response, "clone", { value: () => {
    const result = clone();
    Object.defineProperties(result, { url: { value: url }, type: { value: "basic" }, redirected: { value: options.redirected ?? false } });
    return result;
  } });
  return response;
}

class MemoryCache {
  items = new Map<string, Response>();
  async match(request: Request) { return this.items.get(request.url); }
  async put(request: Request, response: Response) { this.items.set(request.url, response); }
  async keys() { return [...this.items.keys()].map(url => new Request(url)); }
  async delete(request: Request) { return this.items.delete(request.url); }
}

function createHarness(network: Network, options: { unavailable?: boolean } = {}) {
  const stores = new Map<string, MemoryCache>();
  const listeners = new Map<string, Listener>();
  const requests: { request: Request; init?: RequestInit }[] = [];
  const caches = {
    async open(name: string) {
      if (options.unavailable) throw new Error("Storage unavailable");
      if (!stores.has(name)) stores.set(name, new MemoryCache());
      return stores.get(name)!;
    },
    async keys() { return [...stores.keys()]; },
    async delete(name: string) { return stores.delete(name); },
  };
  runInNewContext(serviceWorkerScript("farm"), {
    self: { location: { origin }, clients: { async claim() {} }, addEventListener(name: string, listener: Listener) { listeners.set(name, listener); } },
    URL, Request, Response, caches,
    fetch: async (request: Request, init?: RequestInit) => { requests.push({ request, init }); return network(request, init); },
  });
  return {
    stores, requests,
    async lifecycle(name: "install" | "activate") {
      let promise: Promise<void> | undefined;
      const event: LifecycleEvent = { waitUntil(result) { promise = result; } };
      listeners.get(name)!(event as never);
      await promise;
    },
    fetch(path: string, init: RequestInit = {}, navigation = false) {
      const request = new Request(new URL(path, origin), init);
      if (navigation) Object.defineProperty(request, "mode", { value: "navigate" });
      let response: Promise<Response> | undefined;
      const event: FetchEvent = { request, respondWith(value) { response = value; } };
      listeners.get("fetch")!(event as never);
      return response;
    },
  };
}

function staticNetwork(request: Request) {
  const url = new URL(request.url);
  const asset = pwaAssets.find(entry => entry.path === url.pathname);
  if (asset) return makeResponse(request.url, asset.path === "/offline.html" ? offlineDocument("farm") : "image", { type: asset.contentType });
  return makeResponse(request.url, "static JS", { type: "application/javascript" });
}

test("install caches only explicitly public PWA assets and activation deletes only this app's old cache", async () => {
  const harness = createHarness(async request => staticNetwork(request));
  harness.stores.set("kindle-clover-farm-static-v0", new MemoryCache());
  harness.stores.set("kindle-clover-pos-static-v0", new MemoryCache());
  harness.stores.set("other-cache", new MemoryCache());
  await harness.lifecycle("install");
  await harness.lifecycle("activate");
  assert.deepEqual([...harness.stores.get(cacheName)!.items.keys()].sort(), pwaAssets.map(asset => origin + asset.path).sort());
  assert.ok(harness.requests.every(({ request }) => request.credentials === "same-origin" && request.cache === "no-store" && request.redirect === "error"));
  assert.equal(harness.stores.has("kindle-clover-farm-static-v0"), false);
  assert.equal(harness.stores.has("kindle-clover-pos-static-v0"), true);
  assert.equal(harness.stores.has("other-cache"), true);
});

test("public build assets are cache-first but untrusted responses never enter the cache", async () => {
  const harness = createHarness(async request => {
    const pathname = new URL(request.url).pathname;
    if (pathname.includes("private")) return makeResponse(request.url, "private", { type: "application/javascript", cacheControl: "private, no-store" });
    if (pathname.includes("no-public")) return makeResponse(request.url, "uncacheable", { type: "application/javascript", cacheControl: "max-age=60" });
    if (pathname.includes("redirect")) return makeResponse(request.url, "redirected", { type: "application/javascript", redirected: true });
    if (pathname.includes("vary")) return makeResponse(request.url, "vary", { type: "application/javascript", vary: "Cookie" });
    if (pathname.includes("wrong-type")) return makeResponse(request.url, "login page", { type: "text/html" });
    return staticNetwork(request);
  });
  await harness.lifecycle("install");
  const path = "/_next/static/chunks/fingerprint.js";
  assert.equal(await (await harness.fetch(path))!.text(), "static JS");
  await harness.fetch(path);
  assert.equal(harness.requests.filter(({ request }) => request.url.endsWith(path)).length, 1);
  for (const name of ["private", "no-public", "redirect", "vary", "wrong-type"]) {
    await harness.fetch(`/_next/static/chunks/${name}.js`);
    assert.equal(harness.stores.get(cacheName)!.items.has(`${origin}/_next/static/chunks/${name}.js`), false);
  }
});

test("UI, authentication, API, RSC and private request headers bypass static caching", async () => {
  const harness = createHarness(async request => makeResponse(request.url, "business data", { type: "application/json" }));
  const cases: [string, RequestInit?, boolean?][] = [
    ["/", {}, true], ["/login", {}, true], ["/api/me"], ["/api/auth/session"],
    ["/api/farm/cycles", {}, true], ["/?_rsc=token"], ["/cycle", { headers: { RSC: "1" } }],
    ["/_next/image?url=%2Fprivate.png&w=640&q=75"], ["/_next/static/chunks/app.js?secret=value"],
    ["/_next/static/chunks/app.js", { headers: { Authorization: "Bearer demo" } }],
    ["/_next/static/chunks/app.js", { headers: { Range: "bytes=0-10" } }],
    ["/_next/static/chunks/app.js", { headers: { "Next-Router-Prefetch": "1" } }],
  ];
  for (const [path, init, navigation] of cases) await harness.fetch(path, init, navigation);
  assert.equal(harness.stores.size, 0);
  assert.equal(harness.requests.length, cases.length);
  assert.ok(harness.requests.every(({ init }) => init?.cache === "no-store"));
  assert.equal(harness.fetch("/api/checkout", { method: "POST", body: "order" }), undefined);
  assert.equal(harness.fetch("https://outside.example.test/file.js"), undefined);
  assert.equal(harness.requests.length, cases.length);
});

test("failed UI navigation returns only a public offline document and APIs still fail", async () => {
  let offline = false;
  const harness = createHarness(async request => {
    if (offline) throw new TypeError("Network offline");
    return staticNetwork(request);
  });
  await harness.lifecycle("install");
  offline = true;
  const response = await harness.fetch("/orders?private=demo", {}, true);
  assert.equal(response?.status, 503);
  assert.equal(response?.headers.get("cache-control"), "no-store");
  assert.match(await response!.text(), /ไม่สามารถเชื่อมต่อได้/);
  assert.ok(![...harness.stores.get(cacheName)!.items.keys()].some(key => key.includes("private=demo")));
  await assert.rejects(harness.fetch("/api/me")!);
  await assert.rejects(harness.fetch("/api/me", {}, true)!);
  await assert.rejects(harness.fetch("/?_rsc=private")!);
});

test("bounded build asset cache preserves offline and icon files", async () => {
  const harness = createHarness(async request => staticNetwork(request));
  await harness.lifecycle("install");
  for (let index = 0; index < 130; index++) await harness.fetch(`/_next/static/chunks/${index}.js`);
  const items = harness.stores.get(cacheName)!.items;
  assert.equal(items.size, 128 + pwaAssets.length);
  assert.equal(items.has(`${origin}/_next/static/chunks/0.js`), false);
  for (const asset of pwaAssets) assert.ok(items.has(origin + asset.path));
});

test("worker keeps an offline fallback if access gateway or cache storage prevents precaching", async () => {
  const gated = createHarness(async request => {
    if (request.url.endsWith("/offline.html")) return makeResponse(request.url, "private login page", { cacheControl: "no-store" });
    throw new TypeError("Gateway blocked asset");
  });
  await gated.lifecycle("install");
  assert.equal(gated.stores.get(cacheName)!.items.size, 0);
  assert.match(await (await gated.fetch("/cycle", {}, true))!.text(), /ไม่สามารถเชื่อมต่อได้/);
  const unavailable = createHarness(async () => { throw new TypeError("Offline"); }, { unavailable: true });
  await unavailable.lifecycle("install");
  await unavailable.lifecycle("activate");
  assert.equal((await unavailable.fetch("/", {}, true))?.status, 503);
});
