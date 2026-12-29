// src/app/api/auth/oauth-complete/route.ts
import { NextRequest, NextResponse } from "next/server";
import { backendFetch, BACKEND_CONFIGURED } from "@/lib/server/backend-client";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isProd = process.env.NODE_ENV === "production";
const COOKIE_NAME = isProd ? "__Host-sid" : "sid";
const COOKIE_TTL = 60 * 60 * 24;

function cookieOpts(maxAge: number) {
  return { httpOnly: true, secure: isProd, sameSite: "lax" as const, path: "/", maxAge };
}

/**
 * Backend harus mengirim `?code=<one-time>` (bukan token).
 * Endpoint backend: POST /auth/exchange-oauth-code { code } -> { access_token }
 * Kode berlaku 60 detik dan sekali pakai.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(new URL(`/?oauth_error=${encodeURIComponent(error)}`, req.url));
  }
  if (!code || code.length < 16 || code.length > 256) {
    return NextResponse.redirect(new URL("/?oauth_error=invalid_code", req.url));
  }

  if (!BACKEND_CONFIGURED) {
    return NextResponse.redirect(new URL("/?oauth_error=service_unavailable", req.url));
  }

  try {
    const r = await backendFetch("/auth/exchange-oauth-code", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
      timeoutMs: 8000,
    });
    if (!r.ok) {
      logger.warn("oauth_exchange_failed", { status: r.status });
      return NextResponse.redirect(new URL("/?oauth_error=exchange_failed", req.url));
    }
    const json = (await r.json()) as { access_token?: string };
    if (!json.access_token) {
      return NextResponse.redirect(new URL("/?oauth_error=no_token", req.url));
    }
    const res = NextResponse.redirect(new URL("/?oauth_success=1", req.url));
    res.cookies.set(COOKIE_NAME, json.access_token, cookieOpts(COOKIE_TTL));
    return res;
  } catch (err) {
    logger.error("oauth_exchange_exception", { err: (err as Error).message });
    return NextResponse.redirect(new URL("/?oauth_error=exchange_failed", req.url));
  }
}