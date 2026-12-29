// src/app/api/proxy/news-bridge/[...path]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUPABASE_NEWS_URL = (process.env.SUPABASE_NEWS_URL ?? "").replace(/\/+$/, "");
const SUPABASE_NEWS_ANON_KEY = process.env.SUPABASE_NEWS_ANON_KEY ?? "";

// Hanya izinkan tabel-tabel Supabase B yang dipakai dashboard berita.
const ALLOWED_TABLE_RE =
  /^(articles|news_clusters|media_sources|dprd_[a-z_]+|article_[a-z_]+|scrape_runs|user_activity_log|user_page_views)$/;

// Path yang diizinkan (relative ke Supabase URL)
const ALLOWED = [
  { method: "GET", re: /^rest\/v1\/[a-z_]+$/ },
  { method: "HEAD", re: /^rest\/v1\/[a-z_]+$/ },
  { method: "POST", re: /^rest\/v1\/[a-z_]+$/ },
  { method: "PATCH", re: /^rest\/v1\/[a-z_]+$/ },
  { method: "DELETE", re: /^rest\/v1\/[a-z_]+$/ },
  // Storage public untuk thumbnail (read-only)
  { method: "GET", re: /^storage\/v1\/object\/public\/.+/ },
  // Functions (kalau nanti dipakai scrape-status)
  { method: "POST", re: /^functions\/v1\/scrape-(status|trigger)$/ },
  { method: "GET", re: /^functions\/v1\/scrape-(status|trigger)$/ },
];

function isAllowed(method: string, path: string): boolean {
  return ALLOWED.some((a) => a.method === method && a.re.test(path));
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, ctx);
}
export async function HEAD(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, ctx);
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, ctx);
}
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, ctx);
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handle(req, ctx);
}

async function handle(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  if (!SUPABASE_NEWS_URL || !SUPABASE_NEWS_ANON_KEY) {
    return NextResponse.json(
      {
        message:
          "Server belum dikonfigurasi: SUPABASE_NEWS_URL / SUPABASE_NEWS_ANON_KEY wajib di-set di Environment Variables (server-only).",
      },
      { status: 503 },
    );
  }

  const { path } = await ctx.params;
  const joined = (path ?? []).join("/");
  const method = req.method.toUpperCase();

  if (!isAllowed(method, joined)) {
    return NextResponse.json({ message: "Endpoint tidak tersedia." }, { status: 404 });
  }

  // Validasi tabel untuk rest/v1/<table>
  if (joined.startsWith("rest/v1/")) {
    const table = joined.slice("rest/v1/".length);
    if (!ALLOWED_TABLE_RE.test(table)) {
      return NextResponse.json({ message: "Tabel tidak tersedia." }, { status: 404 });
    }
  }

  const qs = req.nextUrl.search || "";
  const upstreamUrl = `${SUPABASE_NEWS_URL}/${joined}${qs}`;

  const headers: Record<string, string> = {
    apikey: SUPABASE_NEWS_ANON_KEY,
    authorization: `Bearer ${SUPABASE_NEWS_ANON_KEY}`,
    accept: "application/json",
  };

  const ct = req.headers.get("content-type");
  if (ct) headers["content-type"] = ct;

  const prefer = req.headers.get("prefer");
  if (prefer) headers["prefer"] = prefer;

  const range = req.headers.get("range");
  if (range) headers["range"] = range;

  let body: BodyInit | undefined;
  if (method !== "GET" && method !== "HEAD") {
    const ctLower = (ct ?? "").toLowerCase();
    if (ctLower.startsWith("multipart/form-data")) {
      body = await req.arrayBuffer();
    } else {
      body = await req.text();
    }
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    const respHeaders = new Headers();
    const ctUp = upstream.headers.get("content-type");
    if (ctUp) respHeaders.set("content-type", ctUp);
    const cr = upstream.headers.get("content-range");
    if (cr) respHeaders.set("content-range", cr);
    const cl = upstream.headers.get("content-length");
    if (cl) respHeaders.set("content-length", cl);

    if (method === "HEAD") {
      return new NextResponse(null, { status: upstream.status, headers: respHeaders });
    }

    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err) {
    logger.error("news_bridge_failed", { err: (err as Error).message, joined });
    return NextResponse.json(
      { message: "Gagal memuat data berita." },
      { status: 502 },
    );
  }
}