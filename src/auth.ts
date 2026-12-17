import { sessionDiagnostic } from "@/server/services/auth-diagnostics";
import { createHash, randomBytes } from "node:crypto";
import { validateProductionAuth } from "@/server/validation/production-auth.mjs";
import NextAuth, { AuthError, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { credentials } from "@/server/validation/auth";
import { getDatabase } from "@/server/db/client";
import { allowAttempt, verifyPassword } from "@/server/db/credentials";

declare module "next-auth" {
  interface User {
    sessionVersion?: number;
  }
}
const sessionAge = 7 * 24 * 60 * 60;
const sessionDigest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const config = {
  useSecureCookies: process.env.NODE_ENV === "production" ? true : undefined,
  // Auth.js error causes can contain provider and database diagnostics.
  logger: {
    error(error) {
      console.error(
        "[auth]",
        error instanceof AuthError ? error.type : "AuthenticationError",
        sessionDiagnostic(error),
      );
    },
  },
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: sessionAge },
  providers: [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(input) {
        const parsed = credentials.safeParse(input);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        if (!(await allowAttempt("login", email, 10))) return null;
        const user = await getDatabase().user.findUnique({
          where: { email },
          select: {
            id: true,
            name: true,
            email: true,
            passwordHash: true,
            sessionVersion: true,
          },
        });
        const valid = await verifyPassword(
          password,
          user?.passwordHash ??
            "$2b$12$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
        );
        if (!valid || !user?.passwordHash) return null;
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  events: {
    async signOut(event) {
      if (
        "token" in event &&
        event.token?.sub &&
        typeof event.token.sid === "string"
      )
        await getDatabase().session.deleteMany({
          where: {
            userId: event.token.sub,
            sessionToken: sessionDigest(event.token.sid),
          },
        });
    },
  },
  callbacks: {
    redirect({ url, baseUrl }) {
      const origin = new URL(process.env.AUTH_URL ?? baseUrl).origin;
      const dest = URL.parse(url, origin);
      return new URL(
        dest?.origin === origin && dest.pathname === "/login" ? "/login" : "/",
        origin,
      ).href;
    },
    async jwt({ token, user }) {
      if (!token.sub) return null;
      const db = getDatabase();
      if (user) {
        token.version = user.sessionVersion;
        const sid = randomBytes(32).toString("base64url");
        await db.$transaction([
          db.session.deleteMany({
            where: { userId: token.sub, expires: { lte: new Date() } },
          }),
          db.session.create({
            data: {
              userId: token.sub,
              sessionToken: sessionDigest(sid),
              expires: new Date(Date.now() + sessionAge * 1000),
            },
          }),
        ]);
        token.sid = sid;
      }
      if (typeof token.sid !== "string" || typeof token.version !== "number")
        return null;
      const current = await db.session.findFirst({
        where: {
          sessionToken: sessionDigest(token.sid),
          userId: token.sub,
          expires: { gt: new Date() },
          user: { sessionVersion: token.version },
        },
        select: { id: true },
      });
      return current ? token : null;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      return session;
    },
  },
} satisfies NextAuthConfig;
export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  if (process.env.NODE_ENV === "production")
    validateProductionAuth({
      AUTH_SECRET: process.env.AUTH_SECRET,
      AUTH_URL: process.env.AUTH_URL,
    });
  return config;
});
