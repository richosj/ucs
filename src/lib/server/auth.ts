import "server-only";
import { randomBytes } from "node:crypto";
import { compare } from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findMember } from "./postgres";

const SESSION = "ucs-session";
const REMEMBER = "ucs-username";
const lifetime = 60 * 60 * 8;
const options = {
  httpOnly: true, sameSite: "lax", path: "/ucs/admin",
  secure: process.env.NODE_ENV === "production",
} as const;

// A local, single-server session store. Restarts invalidate active sessions.
type Session = { username: string; expires: number };
const runtime = globalThis as typeof globalThis & { ucsSessions?: Map<string, Session> };
const sessions = runtime.ucsSessions ??= new Map<string, Session>();

export async function signIn(username: string, password: string, remember: boolean) {
  if (!username || !password || username.length > 100 || Buffer.byteLength(password) > 72) return false;
  const member = await findMember(username);
  const hash = process.env.UCS_ADMIN_PASSWORD_HASH;
  const valid = member
    ? member.active && await compare(password, member.passwordHash)
    : hash && await compare(password, hash) && username === process.env.UCS_ADMIN_USERNAME;
  if (!valid) return false;

  const jar = await cookies();
  sessions.delete(jar.get(SESSION)?.value || "");
  for (const [key, session] of sessions) {
    if (session.expires <= Date.now()) sessions.delete(key);
  }
  const token = randomBytes(32).toString("base64url");
  sessions.set(token, { username, expires: Date.now() + lifetime * 1000 });
  jar.set(SESSION, token, { ...options, maxAge: lifetime });
  jar.set(REMEMBER, remember ? username : "", { ...options, maxAge: remember ? 30 * 86400 : 0 });
  return true;
}

export async function getAdmin() {
  const token = (await cookies()).get(SESSION)?.value;
  const session = token && sessions.get(token);
  return session && session.expires > Date.now() ? session.username : null;
}

export async function requireAdmin() {
  const username = await getAdmin();
  if (!username) redirect("/admin/login");
  return username;
}

export async function getRememberedUsername() {
  return (await cookies()).get(REMEMBER)?.value.slice(0, 100) ?? "";
}

export async function signOut() {
  const jar = await cookies();
  sessions.delete(jar.get(SESSION)?.value || "");
  jar.set(SESSION, "", { ...options, maxAge: 0 });
}
