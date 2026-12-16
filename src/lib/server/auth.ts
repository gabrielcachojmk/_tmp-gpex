import fs from "node:fs";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { get, resolveData } from "./db";
import { HttpError } from "./http";
import type { PublicUser } from "../domain/dto";

const COOKIE = "gpex_session";
const VIEW_COOKIE = "gpex_view";

const previewUsers = {
  usuario: { id: "preview-usuario", email: "", name: "Usuário", password_hash: "", role: "clinico" as const, created_at: "" },
  admin: { id: "preview-admin", email: "", name: "Admin", password_hash: "", role: "metodologia" as const, created_at: "" },
};
const DUMMY_HASH = bcrypt.hashSync("gpex-invalid-password", 8);

export type UserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: "clinico" | "metodologia";
  created_at: string;
};

function secret() {
  if (process.env.GPEX_SESSION_SECRET) return process.env.GPEX_SESSION_SECRET;
  const file = resolveData("session.secret");
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"));
  return fs.readFileSync(file, "utf8");
}

export function createToken(userId: string) {
  const body = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + 14 * 24 * 60 * 60 * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyToken(token: string) {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as { sub?: string; exp?: number };
    if (!payload.sub || !payload.exp || payload.exp < Date.now()) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

export function publicUser(user: UserRow): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export function authenticate(email: string, password: string) {
  const user = get<UserRow>(`SELECT * FROM users WHERE email = ?`, email.trim());
  const ok = bcrypt.compareSync(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) return null;
  return user;
}

const attempts = new Map<string, { n: number; reset: number }>();

export function assertLoginAllowed(ip: string) {
  const row = attempts.get(ip);
  if (row && row.reset > Date.now() && row.n >= 8) throw new HttpError(429, "Muitas tentativas. Aguarde um pouco.");
}

export function markLoginFailure(ip: string) {
  const row = attempts.get(ip);
  if (!row || row.reset < Date.now()) attempts.set(ip, { n: 1, reset: Date.now() + 15 * 60 * 1000 });
  else row.n += 1;
}

export function clearLoginFailures(ip: string) {
  attempts.delete(ip);
}

export const sessionOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 14,
};

export async function getSessionUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const id = verifyToken(token);
  if (!id) return null;
  return get<UserRow>(`SELECT * FROM users WHERE id = ?`, id) ?? null;
}

export function userForView(view: "usuario" | "admin") {
  return previewUsers[view];
}

export async function previewUser() {
  const jar = await cookies();
  const view = jar.get(VIEW_COOKIE)?.value === "admin" ? "admin" : "usuario";
  return userForView(view);
}

export async function requireUser() {
  return previewUser();
}

export async function requirePageUser() {
  return publicUser(await previewUser());
}

export function requireMethodology(user: UserRow) {
  if (user.role !== "metodologia") throw new HttpError(403, "A metodologia é restrita à equipe interna.");
}

export { COOKIE, VIEW_COOKIE };
