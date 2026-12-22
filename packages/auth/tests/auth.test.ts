import assert from "node:assert/strict";
import { test } from "node:test";
import { Auth } from "@auth/core";
import { buildAuthConfig, readAuthSettings } from "../src/config.ts";
import { authenticateCredentials, refreshAccount, type AuthRepository } from "../src/identity.ts";
import { hashPassword, verifyPassword } from "../src/password.ts";

const email = "owner@example.test";
const password = "demo-password-only-for-test";
const account = { id: "3be1f66f-42af-4556-896d-2ba8147c8776", email, displayName: "Demo", role: "OWNER" as const, active: true, sessionVersion: 0, passwordHash: await hashPassword(password) };

function fixture() {
  const current = { ...account };
  let allowed = true;
  const repository: AuthRepository = {
    async consumeAttempt() { return allowed; },
    async findByEmail(value) { return value === current.email ? current : null; },
    async findById(id) { return id === current.id ? current : null; },
  };
  return { current, repository, block: () => { allowed = false; } };
}

test("scrypt hashes use individual salts and verify only the original password", async () => {
  assert.notEqual(await hashPassword(password), account.passwordHash);
  assert.equal(await verifyPassword(password, account.passwordHash), true);
  assert.equal(await verifyPassword("wrong-password", account.passwordHash), false);
  assert.equal(await verifyPassword(password, null), false);
  await assert.rejects(hashPassword("short"));
});

test("credentials normalize email and reject disabled, invalid and throttled logins", async () => {
  const demo = fixture();
  const result = await authenticateCredentials({ email: " OWNER@EXAMPLE.TEST ", password }, demo.repository);
  assert.equal(result?.id, account.id);
  assert.ok(result && !("passwordHash" in result));
  assert.equal(await authenticateCredentials({ email, password: "bad" }, demo.repository), null);
  assert.equal(await authenticateCredentials({ email: "unknown@example.test", password }, demo.repository), null);
  assert.equal(await authenticateCredentials({ email: "invalid", password }, demo.repository), null);
  demo.current.active = false;
  assert.equal(await authenticateCredentials({ email, password }, demo.repository), null);
  demo.current.active = true;
  demo.block();
  assert.equal(await authenticateCredentials({ email, password }, demo.repository), null);
});

test("session refresh rejects inactive accounts and revoked versions", async () => {
  const demo = fixture();
  assert.equal((await refreshAccount(account.id, 0, demo.repository))?.id, account.id);
  demo.current.active = false;
  assert.equal(await refreshAccount(account.id, 0, demo.repository), null);
  demo.current.active = true;
  demo.current.sessionVersion = 2;
  assert.equal(await refreshAccount(account.id, 0, demo.repository), null);
  assert.equal((await refreshAccount(account.id, 2, demo.repository))?.id, account.id);
});

const farmSettings = { origin: "https://farm.example.test", secret: "farm-test-secret-with-more-than-32-characters", secure: true };
const posSettings = { origin: "https://pos.example.test", secret: "pos-test-secret-with-more-than-32-characters", secure: true };

function browser(application: "farm" | "pos", repository: AuthRepository) {
  const settings = application === "farm" ? farmSettings : posSettings;
  const config = buildAuthConfig(application, settings, repository);
  config.logger = { error() {} };
  const cookies = new Map<string, string>();
  return {
    cookies,
    config,
    async request(path: string, fields?: Record<string, string>) {
      const headers = new Headers({ cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") });
      if (fields) headers.set("Content-Type", "application/x-www-form-urlencoded");
      const response = await Auth(new Request(`${settings.origin}/api/auth/${path}`, {
        method: fields ? "POST" : "GET", headers, body: fields ? new URLSearchParams(fields) : undefined,
      }), config);
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(";");
        const separator = pair.indexOf("=");
        const name = pair.slice(0, separator);
        const value = pair.slice(separator + 1);
        if (!value || /max-age=0(?:;|$)/i.test(cookie)) cookies.delete(name);
        else cookies.set(name, value);
      }
      return response;
    },
  };
}

async function login(client: ReturnType<typeof browser>) {
  const csrf = await (await client.request("csrf")).json();
  return client.request("callback/credentials", { email, password, csrfToken: csrf.csrfToken, callbackUrl: "/" });
}

async function session(client: ReturnType<typeof browser>) {
  return (await client.request("session")).json();
}

test("Auth.js HTTP flow enforces CSRF, separates app cookies and revokes sessions", async () => {
  const demo = fixture();
  const farm = browser("farm", demo.repository);
  const pos = browser("pos", demo.repository);
  assert.equal((await session(farm))?.user, undefined);
  await farm.request("callback/credentials", { email, password, csrfToken: "invalid", callbackUrl: "/" });
  assert.equal((await session(farm))?.user, undefined);
  const loginResponse = await login(farm);
  assert.equal(loginResponse.status, 302);
  assert.equal(loginResponse.headers.get("location"), `${farmSettings.origin}/`);
  const setCookies = loginResponse.headers.getSetCookie().join("; ");
  assert.match(setCookies, /__Host-kindle-farm\.session=/);
  assert.match(setCookies, /HttpOnly/i);
  assert.match(setCookies, /Secure/i);
  assert.match(setCookies, /SameSite=Lax/i);
  const farmSession = await session(farm);
  assert.equal(farmSession.user.id, account.id);
  assert.equal(farmSession.user.role, "OWNER");
  assert.equal(farmSession.user.passwordHash, undefined);
  assert.equal(farmSession.user.sessionVersion, undefined);
  for (const [name, value] of farm.cookies) pos.cookies.set(name, value);
  assert.equal((await session(pos))?.user, undefined);
  const farmToken = farm.cookies.get("__Host-kindle-farm.session")!;
  pos.cookies.set("__Host-kindle-pos.session", farmToken);
  assert.equal((await session(pos))?.user, undefined);
  await login(pos);
  assert.equal((await session(pos)).user.id, account.id);
  demo.current.active = false;
  assert.equal((await session(farm))?.user, undefined);
  assert.equal((await session(pos))?.user, undefined);
  demo.current.active = true;
  demo.current.sessionVersion += 2;
  farm.cookies.set("__Host-kindle-farm.session", farmToken);
  assert.equal((await session(farm))?.user, undefined);
  await login(farm);
  const csrf = await (await farm.request("csrf")).json();
  await farm.request("signout", { csrfToken: csrf.csrfToken, callbackUrl: "/login" });
  assert.equal((await session(farm))?.user, undefined);
});

test("auth settings reject shared secrets and public HTTP, constrain redirects", async () => {
  assert.throws(() => readAuthSettings("farm", { FARM_AUTH_SECRET: farmSettings.secret, POS_AUTH_SECRET: farmSettings.secret }));
  assert.throws(() => readAuthSettings("farm", { FARM_AUTH_SECRET: farmSettings.secret, FARM_AUTH_URL: "http://farm.example.test" }));
  assert.equal(readAuthSettings("farm", { FARM_AUTH_SECRET: farmSettings.secret }).secure, false);
  const config = browser("farm", fixture().repository).config;
  assert.equal(await config.callbacks!.redirect!({ url: "https://evil.example.test", baseUrl: farmSettings.origin }), farmSettings.origin);
  assert.equal(await config.callbacks!.redirect!({ url: "/login", baseUrl: farmSettings.origin }), `${farmSettings.origin}/login`);
});
