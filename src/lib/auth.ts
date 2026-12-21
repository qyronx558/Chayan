import NextAuth, { CredentialsSignin } from "next-auth"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"
import { PrismaAdapter } from "@auth/prisma-adapter"
import { compare } from "bcryptjs"
import { prisma } from "./prisma"
import { clientIp, loginRules, rateLimit } from "./rate-limit"
import { loadAuthState } from "./auth-state"
import { CHALLENGE_COOKIE, CHALLENGE_SECONDS, checkSecondFactor, openNote, sealNote } from "./two-factor"
import { isSessionLive, recordSignIn, revokeSession, sessionIdOf, startSession } from "./user-sessions"
import { logAndReturn } from "@/lib/log-fallback"
import { withConnectorSession } from "@/lib/mcp/actor"

type Role = "USER" | "ADMIN" | "SUPER_ADMIN"

class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited"
}

class SecondFactorSignin extends CredentialsSignin {
  code = "two_factor_invalid"
}

class ChallengeExpiredSignin extends CredentialsSignin {
  code = "challenge_expired"
}

/** Lets the sign-in continue only with a right code. */
async function requireSecondFactor(user: { id: string; twoFactorSecret: string | null }, code: unknown, headers: Headers) {
  if (user.twoFactorSecret && (await checkSecondFactor({ id: user.id, secret: user.twoFactorSecret }, code))) return
  await recordSignIn(user.id, false, headers)
  throw new SecondFactorSignin()
}

/* next/headers is loaded on use: this module is also bundled into the middleware. */

async function requestHeaders(): Promise<Headers> {
  const { headers } = await import("next/headers")
  return headers().catch(() => new Headers())
}

async function cookieStore() {
  const { cookies } = await import("next/headers")
  return cookies()
}

async function readChallengeCookie() {
  return (await cookieStore()).get(CHALLENGE_COOKIE)?.value
}

async function setChallengeCookie(userId: string) {
  ;(await cookieStore()).set(CHALLENGE_COOKIE, await sealNote("two-factor-challenge", { userId }, CHALLENGE_SECONDS), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !process.env.AUTH_URL?.startsWith("http://"),
    path: "/api/auth",
    maxAge: CHALLENGE_SECONDS,
  })
}

async function clearChallengeCookie() {
  ;(await cookieStore()).set(CHALLENGE_COOKIE, "", { path: "/api/auth", maxAge: 0 })
}

/** The code screen, keeping the page the person was heading for. */
async function secondStepUrl(): Promise<string> {
  const store = await cookieStore()
  const target = store.getAll().find((c) => c.name.endsWith("authjs.callback-url"))?.value
  const params = new URLSearchParams({ step: "two-factor" })
  try {
    if (target) {
      const url = new URL(target)
      params.set("callbackUrl", `${url.pathname}${url.search}`)
    }
  } catch {
    // Not a full address: go home after signing in.
  }
  return `/login?${params}`
}

declare module "next-auth" {
  interface User {
    role: Role
  }
  interface Session {
    /** The UserSession row of this device. */
    sessionId?: string
    user: {
      id: string
      role: Role
      name?: string | null
      email?: string | null
      image?: string | null
    }
  }
}

const nextAuth = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  providers: [
    // Google is optional: if its env vars are missing, including it with
    // `undefined` credentials crashes the whole [...nextauth] module and
    // turns EVERY /api/auth/* action (including /session) into an HTML 404.
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          Google({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        totpCode: { label: "2FA Code", type: "text" },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) return null
        if (typeof credentials.email !== "string" || typeof credentials.password !== "string") return null

        // Brute-force guard: caps password and 2FA-code guessing per account and per IP.
        const limit = await rateLimit(loginRules("login", credentials.email, clientIp(request)))
        if (!limit.ok) throw new RateLimitedSignin()

        // A failed read must fail the sign-in. Retrying without the two-step
        // fields would let a password alone in.
        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
          select: { id: true, email: true, name: true, password: true, role: true, image: true, twoFactorEnabled: true, twoFactorSecret: true },
        })
        if (!user || !user.password) return null

        if (!(await compare(credentials.password, user.password))) {
          await recordSignIn(user.id, false, request.headers)
          return null
        }
        if (user.twoFactorEnabled) await requireSecondFactor(user, credentials.totpCode, request.headers)

        return { id: user.id, email: user.email, name: user.name, role: user.role, image: user.image }
      },
    }),
    // Second step after Google: the challenge cookie proves the first one.
    Credentials({
      id: "two-factor",
      name: "two-factor",
      credentials: { code: { label: "2FA Code", type: "text" } },
      async authorize(credentials, request) {
        const challenge = await openNote("two-factor-challenge", await readChallengeCookie())
        if (typeof challenge?.userId !== "string") throw new ChallengeExpiredSignin()

        const limit = await rateLimit(loginRules("login-2fa", challenge.userId, clientIp(request)))
        if (!limit.ok) throw new RateLimitedSignin()

        const user = await prisma.user.findUnique({
          where: { id: challenge.userId },
          select: { id: true, email: true, name: true, role: true, image: true, twoFactorEnabled: true, twoFactorSecret: true },
        })
        if (!user) return null
        // Turned off in the meantime: start again with Google, which now goes straight in.
        if (!user.twoFactorEnabled) throw new ChallengeExpiredSignin()
        await requireSecondFactor(user, credentials.code, request.headers)
        await clearChallengeCookie()

        return { id: user.id, email: user.email, name: user.name, role: user.role, image: user.image }
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (!user.id) return true
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { role: true, twoFactorEnabled: true },
      })
      if (!dbUser) return true
      user.role = dbUser.role
      // The credentials providers above check the code themselves. Google does
      // not know about it, so stop here and ask before any session exists.
      if (dbUser.twoFactorEnabled && account?.type !== "credentials") {
        await setChallengeCookie(user.id)
        return await secondStepUrl()
      }
      return true
    },
    async jwt({ token, user, account, trigger, session }) {
      // `session` here is sent by the browser. Copy only harmless display fields;
      // never let it set id, role or anything else that grants access.
      if (trigger === "update" && session && typeof session === "object") {
        const incoming = session as Record<string, unknown>
        if (typeof incoming.name === "string") token.name = incoming.name.slice(0, 120)
        if (incoming.image === null) token.image = null
        else if (typeof incoming.image === "string" && /^https:\/\//i.test(incoming.image)) {
          token.image = incoming.image.slice(0, 1000)
        }
      }
      if (user) token.authAt = Date.now()

      // Keep long-lived tokens in step with the database. Skipped in the edge
      // middleware (no database there); API routes and pages run this check.
      if (!user && typeof token.id === "string" && process.env.NEXT_RUNTIME !== "edge") {
        const state = await loadAuthState(token.id).catch(logAndReturn("auth", null))
        if (state === "deleted") return null
        if (state) {
          token.role = state.role
          if (
            state.passwordChangedAt &&
            typeof token.authAt === "number" &&
            state.passwordChangedAt > token.authAt + 2000
          ) {
            return null
          }
        }
        if (!(await isSessionLive(token, requestHeaders))) return null
      }
      if (user) {
        if (user.id) {
          token.id = user.id
          token.role = user.role || "USER"
        } else if (user.email) {
          const dbUser = await prisma.user.findUnique({
            where: { email: user.email },
            select: { id: true, role: true },
          })
          if (dbUser) {
            token.id = dbUser.id
            token.role = dbUser.role
          }
        }
        if (user.image) token.image = user.image
        if (account?.provider === "google" && !token.role) {
          token.role = "USER"
        }
        if (typeof token.id === "string") {
          const headers = await requestHeaders()
          token.sid = (await startSession(token.id, headers)) ?? undefined
          await recordSignIn(token.id, true, headers)
        }
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.sessionId = (await sessionIdOf(token)) ?? undefined
        session.user.role = (token.role as Role) || "USER"
        session.user.image =
          token.image !== undefined ? (token.image as string | null) : ((token.picture as string | null) ?? null)
      }
      return session
    },
  },
  events: {
    async signOut(message) {
      const token = "token" in message ? message.token : null
      const sid = token && (await sessionIdOf(token))
      if (sid && typeof token.id === "string") await revokeSession(token.id, sid).catch(logAndReturn("auth", undefined))
    },
  },
})

export const { handlers, signIn, signOut } = nextAuth
export const auth = withConnectorSession(nextAuth.auth)
