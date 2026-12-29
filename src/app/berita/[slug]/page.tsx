// src/app/berita/[slug]/page.tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BeritaDetailView } from "@/components/yudit/berita/berita-detail-view";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ??
  "https://clouddatadprd.vercel.app";

interface PageProps {
  params: Promise<{ slug: string }>;
}

interface ArticleData {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  category: string | null;
  published_at: string | null;
  source: string | null;
  source_url: string | null;
  thumbnail_url: string | null;
}

async function fetchArticle(slug: string): Promise<ArticleData | null> {
  try {
    const res = await fetch(
      `${SITE_URL}/api/public/news/slug/${encodeURIComponent(slug)}`,
      { next: { revalidate: 60 } },
    );
    if (!res.ok) return null;
    return (await res.json()) as ArticleData;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await fetchArticle(slug);
  if (!article) {
    return {
      title: "Berita Tidak Ditemukan",
      robots: { index: false, follow: false },
    };
  }
  const title = article.title || "Berita DPRD";
  const description = (article.summary || "").slice(0, 160);
  return {
    title,
    description,
    openGraph: {
      type: "article",
      title,
      description,
      url: `${SITE_URL}/berita/${slug}`,
      siteName: "DPRD Cloud",
      locale: "id_ID",
      images: article.thumbnail_url ? [{ url: article.thumbnail_url }] : undefined,
      publishedTime: article.published_at ?? undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: article.thumbnail_url ? [article.thumbnail_url] : undefined,
    },
    alternates: { canonical: `${SITE_URL}/berita/${slug}` },
    robots: { index: true, follow: true },
  };
}

export default async function BeritaDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const article = await fetchArticle(slug);
  if (!article) notFound();

  return <BeritaDetailView article={article} />;
}