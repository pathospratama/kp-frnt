// src/app/api/public/news/route.ts
import { NextRequest, NextResponse } from "next/server";
import { backendFetch, BACKEND_CONFIGURED } from "@/lib/server/backend-client";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_QUERY = new Set([
  "page", "limit", "q", "search", "category",
  "sort", "order", "from", "to",
]);

function filterQuery(src: URLSearchParams): string {
  const out = new URLSearchParams();
  for (const [k, v] of src.entries()) {
    if (ALLOWED_QUERY.has(k) && v.length <= 200) out.set(k, v);
  }
  const qs = out.toString();
  return qs ? `?${qs}` : "";
}

const RL = new Map<string, { c: number; r: number }>();
function rateLimit(ip: string): boolean {
  const now = Date.now();
  const b = RL.get(ip);
  if (!b || b.r < now) {
    RL.set(ip, { c: 1, r: now + 60_000 });
    return true;
  }
  b.c += 1;
  return b.c <= 120;
}

function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function GET(req: NextRequest) {
  if (!BACKEND_CONFIGURED) {
    return NextResponse.json({ message: "Layanan belum siap." }, { status: 503 });
  }

  const ip = getIp(req);
  if (!rateLimit(ip)) {
    return NextResponse.json(
      { message: "Terlalu banyak permintaan. Coba lagi nanti." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const qs = filterQuery(req.nextUrl.searchParams);
  // ⭐ Endpoint publik BARU di backend: /berita (bukan /news/articles)
  const url = `/berita${qs}`;

  try {
    const upstream = await backendFetch(url, {
      method: "GET",
      headers: { accept: "application/json" },
    });

    if (!upstream.ok) {
      const status = upstream.status >= 500 ? 502 : upstream.status;
      return NextResponse.json({ message: "Gagal memuat berita." }, { status });
    }

    const raw = await upstream.json();
    const items = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.items)
      ? raw.items
      : Array.isArray(raw?.data)
      ? raw.data
      : [];

    const safe = items.map((a: Record<string, unknown>) => ({
      id: a.id ?? a.article_id ?? null,
      title: a.title ?? "",
      summary: a.summary ?? a.excerpt ?? "",
      category: a.category ?? a.category_name ?? a.category_label ?? null,
      published_at: a.published_at ?? a.created_at ?? null,
      date: a.date ?? null,
      source: a.source ?? a.source_name ?? null,
      source_url: a.source_url ?? null,
      thumbnail_url: a.thumbnail_url ?? a.image_url ?? a.cover_url ?? null,
      slug: a.slug ?? null,
      author: a.author ?? null,
      url: a.url ?? null,
    }));

    return NextResponse.json(
      {
        items: safe,
        total: Number(raw?.total ?? raw?.total_items ?? safe.length),
        page: Number(raw?.page ?? 1),
        limit: Number(raw?.limit ?? safe.length),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      },
    );
  } catch (err) {
    logger.error("public_news_failed", { err: (err as Error).message });
    return NextResponse.json({ message: "Gagal memuat berita." }, { status: 502 });
  }
}