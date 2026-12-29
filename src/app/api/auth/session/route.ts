// src/app/api/auth/session/route.ts
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/server/logger";
import { backendFetch } from "@/lib/server/backend-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isProd = process.env.NODE_ENV === "production";
const COOKIE_SID = isProd ? "__Host-sid" : "sid";
const COOKIE_UID = isProd ? "__Host-uid" : "uid";
const COOKIE_TTL = 60 * 60 * 24;

interface SessionUser {
  id: string;
  email: string;
  username: string;
  role: string;
  owner_id: string | null;
  must_change_password: boolean;
  is_active: boolean;
}

function cookieOpts(maxAge: number) {
  return { httpOnly: true, secure: isProd, sameSite: "lax" as const, path: "/", maxAge };
}

function encodeUserCookie(user: Record<string, unknown>): string {
  const minimal = {
    id: String(user.id ?? ""),
    email: String(user.email ?? ""),
    username: String(user.username ?? ""),
    role: String(user.role ?? "member"),
    owner_id: user.owner_id != null ? String(user.owner_id) : null,
    must_change_password: Boolean(user.must_change_password),
    is_active: user.is_active !== false,
  };
  return Buffer.from(JSON.stringify(minimal), "utf-8").toString("base64url");
}

function decodeUserCookie(raw: string): SessionUser | null {
  try {
    const json = Buffer.from(raw, "base64url").toString("utf-8");
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed.id || !parsed.email) return null;
    return {
      id: String(parsed.id),
      email: String(parsed.email),
      username: String(parsed.username ?? ""),
      role: String(parsed.role ?? "member"),
      owner_id: parsed.owner_id != null ? String(parsed.owner_id) : null,
      must_change_password: Boolean(parsed.must_change_password),
      is_active: parsed.is_active !== false,
    };
  } catch {
    return null;
  }
}

function decodeJwtExp(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8"),
    ) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest) {
  const sid = _req.cookies.get(COOKIE_SID)?.value;
  const uid = _req.cookies.get(COOKIE_UID)?.value;

  if (!sid) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  const exp = decodeJwtExp(sid);
  if (exp !== null) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (exp < nowSec) {
      const res = NextResponse.json({ authenticated: false, user: null });
      res.cookies.delete(COOKIE_SID);
      res.cookies.delete(COOKIE_UID);
      return res;
    }
  }

  if (!uid) {
    logger.warn("session_missing_uid_cookie");
    const res = NextResponse.json({ authenticated: false, user: null });
    res.cookies.delete(COOKIE_SID);
    return res;
  }

  const user = decodeUserCookie(uid);
  if (!user) {
    const res = NextResponse.json({ authenticated: false, user: null });
    res.cookies.delete(COOKIE_SID);
    res.cookies.delete(COOKIE_UID);
    return res;
  }

  return NextResponse.json({ authenticated: true, user });
}

/**
 * PATCH — refresh cookie uid dari backend /profile/me.
 * Dipakai setelah user update profile atau role berubah.
 */
export async function PATCH(_req: NextRequest) {
  const sid = _req.cookies.get(COOKIE_SID)?.value;
  if (!sid) {
    return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401 });
  }

  try {
    const r = await backendFetch("/profile/me", {
      method: "GET",
      headers: { authorization: `Bearer ${sid}` },
      timeoutMs: 5000,
    });
    if (!r.ok) {
      return NextResponse.json({ ok: false }, { status: r.status });
    }
    const user = (await r.json()) as Record<string, unknown>;
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE_UID, encodeUserCookie(user), cookieOpts(COOKIE_TTL));
    return res;
  } catch (err) {
    logger.error("session_patch_failed", { err: (err as Error).message });
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}

export async function DELETE(_req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_SID);
  res.cookies.delete(COOKIE_UID);
  return res;
}