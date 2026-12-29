// src/app/api/public/news/slug/[slug]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { backendFetch, BACKEND_CONFIGURED } from "@/lib/server/backend-client";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,199}$/i;

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  if (!BACKEND_CONFIGURED) {
    return NextResponse.json({ message: "Layanan belum siap." }, { status: 503 });
  }
  const { slug } = await ctx.params;
  if (!SLUG_RE.test(slug)) {
    return NextResponse.json({ message: "Artikel tidak ditemukan." }, { status: 404 });
  }

  try {
    const upstream = await backendFetch(
      `/berita/slug/${encodeURIComponent(slug)}`,
      { method: "GET", headers: { accept: "application/json" } },
    );
    if (!upstream.ok) {
      const st =
        upstream.status === 404 ? 404 : upstream.status >= 500 ? 502 : upstream.status;
      return NextResponse.json({ message: "Artikel tidak ditemukan." }, { status: st });
    }
    const a = (await upstream.json()) as Record<string, unknown>;
    const safe = {
      id: a.id ?? null,
      slug: a.slug ?? slug,
      title: a.title ?? "",
      summary: a.summary ?? "",
      content: a.content ?? "",
      category: a.category ?? null,
      published_at: a.published_at ?? null,
      source: a.source ?? null,
      source_url: a.source_url ?? null,
      thumbnail_url: a.thumbnail_url ?? null,
    };
    return NextResponse.json(safe, {
      headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" },
    });
  } catch (err) {
    logger.error("public_news_slug_failed", { err: (err as Error).message });
    return NextResponse.json({ message: "Gagal memuat artikel." }, { status: 502 });
  }
}