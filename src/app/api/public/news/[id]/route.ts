// src/app/api/public/news/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { backendFetch, BACKEND_CONFIGURED } from "@/lib/server/backend-client";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!BACKEND_CONFIGURED) {
    return NextResponse.json({ message: "Layanan belum siap." }, { status: 503 });
  }
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) {
    return NextResponse.json({ message: "Artikel tidak ditemukan." }, { status: 404 });
  }

  try {
    // ⭐ Endpoint publik BARU di backend: /berita/{id}
    const upstream = await backendFetch(`/berita/${encodeURIComponent(id)}`, {
      method: "GET",
      headers: { accept: "application/json" },
    });

    if (!upstream.ok) {
      const status =
        upstream.status === 404 ? 404 : upstream.status >= 500 ? 502 : upstream.status;
      return NextResponse.json({ message: "Artikel tidak ditemukan." }, { status });
    }

    const a = (await upstream.json()) as Record<string, unknown>;
    const safe = {
      id: a.id ?? a.article_id ?? id,
      title: a.title ?? "",
      summary: a.summary ?? a.excerpt ?? "",
      content: a.content ?? a.body ?? a.html ?? "",
      category: a.category ?? a.category_name ?? a.category_label ?? null,
      published_at: a.published_at ?? a.created_at ?? null,
      date: a.date ?? null,
      source: a.source ?? a.source_name ?? null,
      source_url: a.source_url ?? null,
      thumbnail_url: a.thumbnail_url ?? a.image_url ?? a.cover_url ?? null,
      slug: a.slug ?? null,
      author: a.author ?? null,
      url: a.url ?? null,
    };
    return NextResponse.json(safe, {
      headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" },
    });
  } catch (err) {
    logger.error("public_news_detail_failed", { err: (err as Error).message });
    return NextResponse.json({ message: "Gagal memuat artikel." }, { status: 502 });
  }
}