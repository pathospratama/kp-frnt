// src/app/api/proxy/[...path]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/server/logger";
import { safeClientError } from "@/lib/server/safe-error";
import {
  backendFetch,
  BACKEND_CONFIGURED,
  BACKEND_MAX_BYTES,
} from "@/lib/server/backend-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ────────────────────────────────────────────────────────────
// COOKIES
// ────────────────────────────────────────────────────────────
const isProd = process.env.NODE_ENV === "production";
const COOKIE_SID = isProd ? "__Host-sid" : "sid";
const COOKIE_UID = isProd ? "__Host-uid" : "uid";
const COOKIE_TTL = 60 * 60 * 24;

function cookieOpts(maxAge: number) {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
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

// ────────────────────────────────────────────────────────────
// WHITELIST
// ────────────────────────────────────────────────────────────
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
interface Rule {
  method: Method;
  pattern: RegExp;
  public?: boolean;
}

const ID = "[A-Za-z0-9_-]{1,64}";

const WHITELIST: Rule[] = [
  // Auth
  { method: "POST", pattern: /^\/auth\/register$/ },
  { method: "POST", pattern: /^\/auth\/login$/ },
  { method: "POST", pattern: /^\/auth\/change-password$/ },
  { method: "POST", pattern: /^\/auth\/check-account$/, public: true },
  { method: "POST", pattern: /^\/auth\/reset-password$/, public: true },
  { method: "POST", pattern: /^\/auth\/exchange-oauth-code$/, public: true },

  // Profile
  { method: "GET",    pattern: /^\/profile\/?$/ },
  { method: "GET",    pattern: /^\/profile\/me$/ },
  { method: "PATCH",  pattern: /^\/profile\/me$/ },
  { method: "PATCH",  pattern: /^\/profile\/personal$/ },
  { method: "PATCH",  pattern: /^\/profile\/professional$/ },
  { method: "PATCH",  pattern: /^\/profile\/preferences$/ },
  { method: "GET",    pattern: /^\/profile\/notifications$/ },
  { method: "PATCH",  pattern: /^\/profile\/notifications$/ },
  { method: "GET",    pattern: /^\/profile\/account-stats$/ },
  { method: "GET",    pattern: /^\/profile\/my-uploads$/ },
  { method: "GET",    pattern: /^\/profile\/my-edits$/ },
  { method: "GET",    pattern: /^\/profile\/sessions$/ },
  { method: "DELETE", pattern: /^\/profile\/sessions$/ },
  { method: "DELETE", pattern: new RegExp(`^/profile/sessions/${ID}$`) },
  { method: "GET",    pattern: /^\/profile\/activity$/ },
  { method: "POST",   pattern: /^\/profile\/track-page$/ },
  { method: "GET",    pattern: /^\/profile\/page-views$/ },
  { method: "GET",    pattern: /^\/profile\/storage$/ },
  { method: "POST",   pattern: /^\/profile\/change-password$/ },

  // OAuth
  { method: "GET", pattern: /^\/oauth\/google\/connect$/ },
  { method: "GET", pattern: /^\/oauth\/google\/callback$/ },

  // Drives
  { method: "GET",    pattern: /^\/drives\/?$/ },
  { method: "GET",    pattern: /^\/drives\/pool$/ },
  { method: "POST",   pattern: /^\/drives\/refresh-quota$/ },
  { method: "DELETE", pattern: new RegExp(`^/drives/${ID}$`) },

  // Files
  { method: "GET",    pattern: /^\/files\/?$/ },
  { method: "GET",    pattern: /^\/files\/categories$/ },
  { method: "GET",    pattern: /^\/files\/stats$/ },
  { method: "POST",   pattern: /^\/files\/upload$/ },
  { method: "POST",   pattern: /^\/files\/upload\/init$/ },
  { method: "GET",    pattern: /^\/files\/upload\/[A-Za-z0-9_-]+\/status$/ },
  { method: "POST",   pattern: /^\/files\/upload\/[A-Za-z0-9_-]+\/complete$/ },
  { method: "GET",    pattern: new RegExp(`^/files/${ID}/(download|preview)$`) },
  { method: "DELETE", pattern: new RegExp(`^/files/${ID}$`) },
  { method: "GET",    pattern: /^\/files\/in-folder\/[A-Za-z0-9_-]+$/ },
  { method: "GET",    pattern: /^\/files\/monthly-folders$/ },
  { method: "PATCH",  pattern: new RegExp(`^/files/${ID}/category$`) },
  { method: "POST",   pattern: new RegExp(`^/files/${ID}/reclassify$`) },
  { method: "POST",   pattern: /^\/files\/bulk-delete$/ },
  { method: "POST",   pattern: /^\/files\/bulk-category$/ },

  // Folders
  { method: "GET",    pattern: /^\/folders\/?$/ },
  { method: "POST",   pattern: /^\/folders\/?$/ },
  { method: "PATCH",  pattern: new RegExp(`^/folders/${ID}$`) },
  { method: "DELETE", pattern: new RegExp(`^/folders/${ID}$`) },

  // Categories
  { method: "GET",    pattern: /^\/categories\/?$/ },
  { method: "POST",   pattern: /^\/categories\/?$/ },
  { method: "PATCH",  pattern: new RegExp(`^/categories/${ID}$`) },
  { method: "DELETE", pattern: new RegExp(`^/categories/${ID}$`) },

  // Share
  { method: "POST",   pattern: /^\/share\/create$/ },
  { method: "DELETE", pattern: new RegExp(`^/share/${ID}$`) },
  { method: "GET",    pattern: new RegExp(`^/share/${ID}/(info|download|preview)$`), public: true },

  // Collaborators
  { method: "GET",    pattern: /^\/collaborators\/?$/ },
  { method: "GET",    pattern: /^\/collaborators\/stats$/ },
  { method: "GET",    pattern: /^\/collaborators\/stats\/summary$/ },
  { method: "GET",    pattern: /^\/collaborators\/[A-Za-z0-9_-]+\/uploads$/ },
  { method: "GET",    pattern: /^\/collaborators\/[A-Za-z0-9_-]+\/edits$/ },
  { method: "POST",   pattern: /^\/collaborators\/?$/ },
  { method: "PATCH",  pattern: new RegExp(`^/collaborators/${ID}$`) },
  { method: "DELETE", pattern: new RegExp(`^/collaborators/${ID}$`) },

  // Assignments
  { method: "POST",   pattern: /^\/assignments\/?$/ },
  { method: "GET",    pattern: /^\/assignments\/file\/[A-Za-z0-9_-]+$/ },
  { method: "GET",    pattern: /^\/assignments\/user\/[A-Za-z0-9_-]+$/ },
  { method: "DELETE", pattern: new RegExp(`^/assignments/${ID}$`) },
  { method: "GET",    pattern: /^\/assignments\/my$/ },

  // Docs
  { method: "GET",    pattern: new RegExp(`^/docs/${ID}$`) },
  { method: "PATCH",  pattern: new RegExp(`^/docs/${ID}$`) },
  { method: "GET",    pattern: new RegExp(`^/docs/${ID}/versions$`) },
  { method: "GET",    pattern: new RegExp(`^/docs/${ID}/versions/\\d+$`) },
  { method: "POST",   pattern: new RegExp(`^/docs/${ID}/versions/\\d+/restore$`) },
  { method: "GET",    pattern: new RegExp(`^/docs/${ID}/raw$`) },
  { method: "POST",   pattern: new RegExp(`^/docs/${ID}/convert-to-gdoc$`) },
  { method: "GET",    pattern: new RegExp(`^/docs/${ID}/google-doc-info$`) },
  { method: "POST",   pattern: new RegExp(`^/docs/${ID}/sync-from-gdoc$`) },
  { method: "DELETE", pattern: new RegExp(`^/docs/${ID}/google-doc$`) },
  { method: "POST",   pattern: new RegExp(`^/docs/${ID}/upload-image$`) },

  // Conversions
  { method: "GET",  pattern: /^\/conversions\/operations$/ },
  { method: "POST", pattern: /^\/conversions\/?$/ },
  { method: "GET",  pattern: /^\/conversions\/jobs$/ },
  { method: "GET",  pattern: new RegExp(`^/conversions/files/${ID}/lineage$`) },

  // Scan
  { method: "POST",   pattern: /^\/scan\/sessions$/ },
  { method: "GET",    pattern: /^\/scan\/sessions$/ },
  { method: "GET",    pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+$/ },
  { method: "PATCH",  pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+$/ },
  { method: "DELETE", pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+$/ },
  { method: "POST",   pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+\/pages$/ },
  { method: "PATCH",  pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+\/pages\/[A-Za-z0-9_-]+$/ },
  { method: "DELETE", pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+\/pages\/[A-Za-z0-9_-]+$/ },
  { method: "POST",   pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+\/pages\/reorder$/ },
  { method: "POST",   pattern: /^\/scan\/sessions\/[A-Za-z0-9_-]+\/process$/ },

  // ============================================================
  // NEWS BRIDGE — /news/* (admin-only di backend via require_news_admin)
  // Whitelist ketat per method+path, JANGAN pakai wildcard /^\/news\//
  // ============================================================

  // Articles CRUD
  { method: "GET",    pattern: /^\/news\/articles$/ },
  { method: "POST",   pattern: /^\/news\/articles$/ },
  { method: "GET",    pattern: /^\/news\/articles\/[A-Za-z0-9_-]+$/ },
  { method: "PATCH",  pattern: /^\/news\/articles\/[A-Za-z0-9_-]+$/ },
  { method: "DELETE", pattern: /^\/news\/articles\/[A-Za-z0-9_-]+$/ },
  { method: "PATCH",  pattern: /^\/news\/articles\/[A-Za-z0-9_-]+\/curation$/ },
  { method: "POST",   pattern: /^\/news\/articles\/bulk-curation$/ },

  // Thumbnail
  { method: "POST",   pattern: /^\/news\/upload-thumbnail$/ },
  { method: "DELETE", pattern: /^\/news\/thumbnail$/ },

  // Master data (admin)
  { method: "GET", pattern: /^\/news\/categories$/ },
  { method: "GET", pattern: /^\/news\/commissions$/ },
  { method: "GET", pattern: /^\/news\/factions$/ },
  { method: "GET", pattern: /^\/news\/dapils$/ },
  { method: "GET", pattern: /^\/news\/members$/ },
  { method: "GET", pattern: /^\/news\/sources$/ },
  { method: "GET", pattern: /^\/news\/meta\/options$/ },

  // Dashboard stats
  { method: "GET", pattern: /^\/news\/stats$/ },
  { method: "GET", pattern: /^\/news\/rankings\/members$/ },
  { method: "GET", pattern: /^\/news\/clusters$/ },
  { method: "GET", pattern: /^\/news\/scrape-runs$/ },
  { method: "GET", pattern: /^\/news\/health$/ },

  // Transfer
  { method: "POST", pattern: /^\/transfer\/request$/ },
  { method: "POST", pattern: /^\/transfer\/verify$/ },
  { method: "POST", pattern: /^\/transfer\/execute$/ },
  { method: "POST", pattern: /^\/transfer\/cancel$/ },
  { method: "GET",  pattern: /^\/transfer\/?$/ },
  { method: "GET",  pattern: /^\/transfer\/[A-Za-z0-9_-]+$/ },

  // Notifications
  { method: "GET",  pattern: /^\/notifications\/health$/ },
  { method: "POST", pattern: /^\/notifications\/cron\/monthly-report$/, public: true },
  { method: "POST", pattern: /^\/notifications\/cron\/drive-health-check$/, public: true },

  // System
  { method: "GET", pattern: /^\/$/ },
  { method: "GET", pattern: /^\/health$/ },
];

// ────────────────────────────────────────────────────────────
// CSRF & ORIGIN HELPERS
// ────────────────────────────────────────────────────────────
const SAFE_METHODS = new Set<Method>(["GET", "HEAD", "OPTIONS"]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function getExpectedOrigin(req: NextRequest): string {
  const host =
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    req.nextUrl.protocol.replace(":", "");
  return host ? `${proto}://${host}` : req.nextUrl.origin;
}

function verifySameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "https";

  const sfs = req.headers.get("sec-fetch-site");
  if (sfs === "cross-site") return false;

  if (!origin || !host) return false;
  try {
    const u = new URL(origin);
    return u.host === host && u.protocol === `${proto}:`;
  } catch {
    return false;
  }
}

// ────────────────────────────────────────────────────────────
// RATE LIMIT
// ────────────────────────────────────────────────────────────
function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

async function rateLimit(ip: string, isMutation: boolean): Promise<boolean> {
  const max = isMutation ? 30 : 120;
  const windowSec = 60;
  const key = `rl:${ip}:${isMutation ? "m" : "g"}`;
  const uUrl = process.env.UPSTASH_REDIS_REST_URL;
  const uTok = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (uUrl && uTok) {
    try {
      const res = await fetch(`${uUrl}/pipeline`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${uTok}`,
          "content-type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, windowSec, "NX"],
        ]),
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) {
        logger.warn("ratelimit_unavailable", { status: res.status });
        return false;
      }
      const data = (await res.json()) as Array<{ result: number }>;
      return Number(data?.[0]?.result ?? 0) <= max;
    } catch (err) {
      logger.warn("ratelimit_exception", { err: (err as Error).message });
      return false;
    }
  }

  const g = globalThis as unknown as {
    __rlStore?: Map<string, { c: number; r: number }>;
  };
  g.__rlStore ??= new Map();
  const now = Date.now();
  const b = g.__rlStore.get(key);
  if (!b || b.r < now) {
    g.__rlStore.set(key, { c: 1, r: now + windowSec * 1000 });
    return true;
  }
  b.c += 1;
  return b.c <= max;
}

// ────────────────────────────────────────────────────────────
// ⭐ SANITIZE — FIX: jangan hapus "token" & "expires_at"
// ────────────────────────────────────────────────────────────
const SENSITIVE_KEYS = new Set([
  // Auth tokens (HARUS di-strip dari response)
  "access_token",
  "refresh_token",
  "id_token",
  "sid",
  "token_type",
  "expires_in",
  // Password & secret
  "password",
  "password_hash",
  "secret",
  "api_key",
  "service_key",
  "private_key",
  // ⚠️ JANGAN tambahkan "token" di sini — share pakai field "token"
  // ⚠️ JANGAN tambahkan "expires_at" di sini — share butuh info expiry
]);

const URL_SCRUB = [
  /https?:\/\/[a-z0-9-]+\.up\.railway\.app[^\s"']*/gi,
  /https?:\/\/[^/\s"'?#&]*\.supabase\.co[^\s"']*/gi,
  /https?:\/\/[^/\s"'?#&]*\.vercel\.app[^\s"']*/gi,
  /https?:\/\/[^/\s"'?#&]*\.fly\.dev[^\s"']*/gi,
  /https?:\/\/[^/\s"'?#&]*\.internal[^\s"']*/gi,
  /https?:\/\/[^/\s"'?#&]*\.local[^\s"']*/gi,
  /\b(?:10|127)\.\d{1,3}\.\d{1,3}\.\d{1,3}(?::\d+)?\b/g,
  /\b192\.168\.\d{1,3}\.\d{1,3}(?::\d+)?\b/g,
  /\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}(?::\d+)?\b/g,
];

/**
 * ⭐ FIX: Preserve public Supabase Storage URLs.
 *
 * URL seperti `https://xxx.supabase.co/storage/v1/object/public/news-thumbnails/...`
 * adalah **public by design** — dipakai frontend untuk render `<img>` thumbnail,
 * avatar, dll. Redacting URL ini menyebabkan gambar gagal load (fallback placeholder).
 *
 * URL internal lain (rest API, private storage, Railway, dll) tetap di-redact.
 */
function scrubText(s: string): string {
  let out = s;
  for (const re of URL_SCRUB) {
    out = out.replace(re, (match) => {
      // Preserve public Supabase Storage URLs — meant to be public
      if (match.includes("/storage/v1/object/public/")) {
        return match;
      }
      return "[redacted]";
    });
  }
  out = out.replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [redacted]");
  return out;
}

function sanitizeJson<T>(val: T): T {
  if (Array.isArray(val)) return val.map(sanitizeJson) as unknown as T;
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) continue;
      out[k] = sanitizeJson(v);
    }
    return out as T;
  }
  if (typeof val === "string") return scrubText(val) as unknown as T;
  return val;
}

// ────────────────────────────────────────────────────────────
// NO-OP
// ────────────────────────────────────────────────────────────
const NOOP_ENDPOINTS: Array<{ method: Method; pattern: RegExp }> = [
  { method: "POST", pattern: /^\/profile\/track-page$/ },
  { method: "POST", pattern: /^\/profile\/track-activity$/ },
];

// ────────────────────────────────────────────────────────────
// HANDLER
// ────────────────────────────────────────────────────────────
type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const { path } = await ctx.params;
  const joined = "/" + (path ?? []).join("/");
  const method = req.method.toUpperCase() as Method;
  const reqId = crypto.randomUUID().slice(0, 8);

  // ⭐ FIX: Forward query string dari URL asli ke backend
  const queryString = req.nextUrl.search || "";
  const joinedWithQuery = queryString ? `${joined}${queryString}` : joined;

  if (method === "POST" && joined === "/auth/logout") {
    const res = new NextResponse(null, { status: 204 });
    res.cookies.delete(COOKIE_SID);
    res.cookies.delete(COOKIE_UID);
    return res;
  }

  const noop = NOOP_ENDPOINTS.find(
    (n) => n.method === method && n.pattern.test(joined),
  );
  if (noop) {
    try {
      const body = await req.json().catch(() => ({}));
      logger.info("analytics_event", {
        path: joined,
        body,
        ip: getClientIp(req),
      });
    } catch {
      /* ignore */
    }
    return new NextResponse(null, {
      status: 204,
      headers: { "x-request-id": reqId, "x-proxy": "bff-noop" },
    });
  }

  if (!BACKEND_CONFIGURED) {
    logger.error("backend_not_configured", { reqId, path: joined });
    return NextResponse.json(
      { message: "Layanan belum siap." },
      { status: 503, headers: { "x-request-id": reqId } },
    );
  }

  const rule = WHITELIST.find(
    (r) => r.method === method && r.pattern.test(joined),
  );
  if (!rule) {
    return NextResponse.json(
      { message: "Endpoint tidak tersedia." },
      { status: 404, headers: { "x-request-id": reqId } },
    );
  }

  if (!SAFE_METHODS.has(method) && !rule.public) {
    if (!verifySameOrigin(req)) {
      logger.warn("csrf_rejected", { reqId, path: joined, method });
      return NextResponse.json(
        { message: "Permintaan ditolak." },
        { status: 403, headers: { "x-request-id": reqId } },
      );
    }
  }

  const ip = getClientIp(req);
  if (!(await rateLimit(ip, !SAFE_METHODS.has(method)))) {
    return NextResponse.json(
      { message: "Terlalu banyak permintaan. Coba lagi nanti." },
      { status: 429, headers: { "Retry-After": "60", "x-request-id": reqId } },
    );
  }

  const cl = Number(req.headers.get("content-length") ?? "0");
  if (cl > BACKEND_MAX_BYTES) {
    return NextResponse.json(
      {
        message: `File terlalu besar (maks ${Math.floor(
          BACKEND_MAX_BYTES / 1024 / 1024,
        )} MB).`,
      },
      { status: 413, headers: { "x-request-id": reqId } },
    );
  }

  const headers = new Headers();
  const SAFE_REQ_HEADERS = [
    "content-type",
    "accept",
    "accept-language",
    "user-agent",      // ⭐ WAJIB — UA parser backend butuh ini
    "x-forwarded-for", // ⭐ IP klien asli
    "x-real-ip",       // ⭐ fallback IP
    "if-match",
    "if-none-match",
    "range",
  ];
  for (const h of SAFE_REQ_HEADERS) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }

  const sid = req.cookies.get(COOKIE_SID)?.value;
  if (sid) headers.set("authorization", `Bearer ${sid}`);

  if (joined.startsWith("/notifications/cron/") && process.env.CRON_SECRET) {
    headers.set("x-cron-secret", process.env.CRON_SECRET);
  }

  let body: BodyInit | undefined;
  if (!SAFE_METHODS.has(method) && method !== "OPTIONS") {
    const ct = (req.headers.get("content-type") ?? "").toLowerCase();
    if (ct.startsWith("multipart/form-data")) {
      body = await req.arrayBuffer();
    } else {
      body = await req.text();
    }
  }

  const isOAuthCallback = joined === "/oauth/google/callback";

  let upstream: Response;
  try {
    upstream = await backendFetch(joinedWithQuery, {
      method,
      headers,
      body,
      redirect: isOAuthCallback ? "manual" : "follow",
      maxRetries: isOAuthCallback ? 0 : undefined,
    });
  } catch (err) {
    const e = (err as Error).message;
    const status =
      e === "backend_timeout"
        ? 504
        : e === "backend_not_configured"
          ? 503
          : 502;
    logger.error("proxy_upstream_error", { reqId, path: joined, err: e });
    return NextResponse.json(safeClientError(status), {
      status,
      headers: { "x-request-id": reqId },
    });
  }

  const respHeaders = new Headers();
  const SAFE_RES_HEADERS = [
    "content-type",
    "content-disposition",
    "etag",
    "last-modified",
    "accept-ranges",
    "content-range",
  ];
  for (const h of SAFE_RES_HEADERS) {
    const v = upstream.headers.get(h);
    if (v) respHeaders.set(h, v);
  }
  if (!respHeaders.has("cache-control")) {
    respHeaders.set(
      "cache-control",
      /(download|preview|raw)/.test(joined)
        ? "private, max-age=60"
        : "no-store, no-cache, must-revalidate, private",
    );
  }
  respHeaders.set("x-content-type-options", "nosniff");
  respHeaders.set("x-request-id", reqId);
  respHeaders.set("x-proxy", "bff");

  // ⭐ Teruskan redirect OAuth callback langsung ke browser (origin sendiri saja)
  if (isOAuthCallback && REDIRECT_STATUSES.has(upstream.status)) {
    const loc = upstream.headers.get("location");
    const expectedOrigin = getExpectedOrigin(req);
    if (loc) {
      let target: URL | null = null;
      try {
        target = new URL(loc, expectedOrigin);
      } catch {
        target = null;
      }

      if (target && target.origin === expectedOrigin) {
        const redirectHeaders = new Headers({
          "cache-control": "no-store, no-cache, must-revalidate, private",
          "x-content-type-options": "nosniff",
          "x-request-id": reqId,
          "x-proxy": "bff",
        });
        return NextResponse.redirect(target.toString(), {
          status: upstream.status,
          headers: redirectHeaders,
        });
      }

      logger.warn("oauth_redirect_origin_mismatch", {
        reqId,
        targetOrigin: target?.origin ?? "invalid",
        expectedOrigin,
      });
    }

    return NextResponse.json(
      { message: "Redirect autentikasi tidak valid." },
      { status: 502, headers: respHeaders },
    );
  }

  const contentType = (
    upstream.headers.get("content-type") ?? ""
  ).toLowerCase();

  // ⭐ Jangan jalankan scrubText() pada auth_url Google OAuth yang sudah terverifikasi
  if (
    joined === "/oauth/google/connect" &&
    method === "GET" &&
    upstream.ok &&
    contentType.includes("application/json")
  ) {
    try {
      const json = (await upstream.json()) as { auth_url?: unknown };
      if (
        typeof json?.auth_url === "string" &&
        json.auth_url.startsWith("https://accounts.google.com/")
      ) {
        const parsed = new URL(json.auth_url);
        if (parsed.origin === "https://accounts.google.com") {
          return NextResponse.json(
            { auth_url: json.auth_url },
            { status: upstream.status, headers: respHeaders },
          );
        }
      }
    } catch {
      /* fallthrough to 502 */
    }
    return NextResponse.json(
      { message: "URL autentikasi tidak valid." },
      { status: 502, headers: respHeaders },
    );
  }

  if (joined === "/auth/login" && upstream.ok) {
    try {
      const json = (await upstream.clone().json()) as {
        access_token?: string;
        user?: Record<string, unknown>;
      };
      const token = json?.access_token;
      const userObj = json?.user;

      if (token && userObj) {
        const safe = sanitizeJson({ user: userObj });
        const res = NextResponse.json(safe, {
          status: upstream.status,
          headers: respHeaders,
        });
        res.cookies.set(COOKIE_SID, token, cookieOpts(COOKIE_TTL));
        res.cookies.set(
          COOKIE_UID,
          encodeUserCookie(userObj),
          cookieOpts(COOKIE_TTL),
        );
        return res;
      }
    } catch {
      /* fallthrough */
    }
  }

  if (joined === "/auth/register" && upstream.ok) {
    try {
      const json = (await upstream.clone().json()) as {
        access_token?: string;
        user?: Record<string, unknown>;
      };
      const token = json?.access_token;
      const userObj = json?.user;

      if (token && userObj) {
        const safe = sanitizeJson({ user: userObj });
        const res = NextResponse.json(safe, {
          status: upstream.status,
          headers: respHeaders,
        });
        res.cookies.set(COOKIE_SID, token, cookieOpts(COOKIE_TTL));
        res.cookies.set(
          COOKIE_UID,
          encodeUserCookie(userObj),
          cookieOpts(COOKIE_TTL),
        );
        return res;
      }
    } catch {
      /* fallthrough */
    }
  }

  if (!contentType.includes("application/json")) {
    const cl2 = upstream.headers.get("content-length");
    if (cl2) respHeaders.set("content-length", cl2);

    if (method === "HEAD" || !upstream.body) {
      return new NextResponse(null, {
        status: upstream.status,
        headers: respHeaders,
      });
    }
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: respHeaders,
    });
  }

  try {
    const json = await upstream.json();
    return NextResponse.json(sanitizeJson(json), {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch {
    const text = await upstream.text();
    return new NextResponse(scrubText(text), {
      status: upstream.status,
      headers: respHeaders,
    });
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const HEAD = handle;
export const OPTIONS = handle;
