import type { DefaultSession, NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { Application } from "@kindle-clover/shared";
import { authenticateCredentials, refreshAccount, type AuthRepository } from "./identity.ts";
import { authRepository } from "./repository.ts";

export type AuthSettings = { origin: string; secret: string; secure: boolean };

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & { id: string; role: "OWNER" | "MEMBER" };
  }
  interface User {
    sessionVersion?: number;
  }
}

export function readAuthSettings(application: Application, environment: Readonly<Record<string, string | undefined>> = process.env): AuthSettings {
  const prefix = application.toUpperCase();
  const secret = environment[`${prefix}_AUTH_SECRET`];
  const otherSecret = environment[`${application === "farm" ? "POS" : "FARM"}_AUTH_SECRET`];
  if (!secret || secret.length < 32 || secret === otherSecret) throw new Error(`Set a distinct ${prefix}_AUTH_SECRET of at least 32 characters`);
  const url = new URL(environment[`${prefix}_AUTH_URL`] ?? `http://localhost:${application === "farm" ? 3000 : 3001}`);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${prefix}_AUTH_URL must be an HTTPS origin or local HTTP origin`);
  }
  return { origin: url.origin, secret, secure: url.protocol === "https:" };
}

export function buildAuthConfig(application: Application, settings: AuthSettings, repository: AuthRepository = authRepository): NextAuthConfig {
  const cookie = (suffix: string) => ({
    name: `${settings.secure ? "__Host-" : ""}kindle-${application}.${suffix}`,
    options: { httpOnly: true, sameSite: "lax" as const, path: "/", secure: settings.secure },
  });
  return {
    secret: settings.secret,
    trustHost: true,
    basePath: "/api/auth",
    useSecureCookies: settings.secure,
    pages: { signIn: "/login", error: "/login" },
    session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
    cookies: { sessionToken: cookie("session"), csrfToken: cookie("csrf"), callbackUrl: cookie("callback") },
    providers: [Credentials({
      credentials: { email: { label: "อีเมล", type: "email" }, password: { label: "รหัสผ่าน", type: "password" } },
      async authorize(credentials) {
        const account = await authenticateCredentials(credentials, repository);
        return account ? { id: account.id, email: account.email, name: account.displayName, sessionVersion: account.sessionVersion } : null;
      },
    })],
    callbacks: {
      async jwt({ token, user }) {
        if (user) {
          token.sessionVersion = user.sessionVersion;
          token.app = application;
          token.signedInAt = Math.floor(Date.now() / 1000);
        }
        if (!token.sub || typeof token.sessionVersion !== "number" || token.app !== application ||
          typeof token.signedInAt !== "number" || Date.now() / 1000 - token.signedInAt >= 8 * 60 * 60) return null;
        const account = await refreshAccount(token.sub, token.sessionVersion, repository);
        if (!account) return null;
        token.name = account.displayName;
        token.email = account.email;
        token.role = account.role;
        return token;
      },
      session({ session, token }) {
        session.user.id = token.sub!;
        session.user.role = token.role === "OWNER" ? "OWNER" : "MEMBER";
        return session;
      },
      redirect({ url }) {
        try {
          const destination = new URL(url, settings.origin);
          if (destination.origin === settings.origin) return destination.href;
        } catch { /* Ignore malformed redirect targets. */ }
        return settings.origin;
      },
    },
    logger: { error(error) { console.error("Authentication error:", error.name); } },
  };
}
