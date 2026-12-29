// src/app/api/public/news/trending/route.ts
import { NextRequest, NextResponse } from "next/server";
import { backendFetch, BACKEND_CONFIGURED } from "@/lib/server/backend-client";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_QUERY = new Set(["limit", "days_back", "days_ahead"]);

function filterQuery(src: URLSearchParams): string {
  const out = new URLSearchParams();
  for (const [k, v] of src.entries()) {
    if (ALLOWED_QUERY.has(k) && v.length <= 20) out.set(k, v);
  }
  const qs = out.toString();
  return qs ? `?${qs}` : "";
}

export async function GET(req: NextRequest) {
  if (!BACKEND_CONFIGURED) {
    return NextResponse.json({ message: "Layanan belum siap." }, { status: 503 });
  }

  const qs = filterQuery(req.nextUrl.searchParams);
  try {
    const upstream = await backendFetch(`/berita/trending${qs}`, {
      method: "GET",
      headers: { accept: "application/json" },
    });
    if (!upstream.ok) {
      const st = upstream.status >= 500 ? 502 : upstream.status;
      return NextResponse.json({ message: "Gagal memuat trending." }, { status: st });
    }
    const raw = await upstream.json();
    const items = Array.isArray(raw?.items) ? raw.items : [];

    const safe = items.map((a: Record<string, unknown>) => ({
      id: a.id ?? null,
      title: a.title ?? "",
      summary: a.summary ?? "",
      category: a.category ?? null,
      published_at: a.published_at ?? null,
      source: a.source ?? null,
      source_url: a.source_url ?? null,
      thumbnail_url: a.thumbnail_url ?? null,
    }));

    return NextResponse.json(
      { items: safe, total: safe.length, window: raw?.window ?? null },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" } },
    );
  } catch (err) {
    logger.error("public_news_trending_failed", { err: (err as Error).message });
    return NextResponse.json({ message: "Gagal memuat trending." }, { status: 502 });
  }
}