// src/components/yudit/berita/berita-detail-view.tsx
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Cloud, Calendar, ExternalLink, ArrowLeft, Home, Share2, Check,
  Newspaper, ChevronRight, Clock, Tag, Globe2,
} from "lucide-react";
import { useState } from "react";

const MONTHS_ID = [
  "Jan","Feb","Mar","Apr","Mei","Jun",
  "Jul","Agu","Sep","Okt","Nov","Des",
];

function formatDateID(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateLong(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const days = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
  const months = [
    "Januari","Februari","Maret","April","Mei","Juni",
    "Juli","Agustus","September","Oktober","November","Desember",
  ];
  return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function readingTime(html: string): number {
  const text = html.replace(/<[^>]+>/g, " ");
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

interface Article {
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

export function BeritaDetailView({ article }: { article: Article }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const minutes = readingTime(article.content || article.summary || "");

  const share = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({ title: article.title, text: article.summary, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="yudit-ambient min-h-screen">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-[var(--y-border)] bg-[var(--y-bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/berita" className="flex items-center gap-2.5 transition-opacity hover:opacity-80">
            <div className="y-gradient-brand y-glow-primary grid h-9 w-9 place-items-center rounded-xl">
              <Cloud size={20} className="text-white" fill="currentColor" />
            </div>
            <div className="leading-tight">
              <div className="text-[16px] font-bold tracking-tight text-[var(--y-text)]">
                DPRD<span className="y-gradient-text">Cloud</span>
              </div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--y-text-mute)]">
                Berita Publik
              </div>
            </div>
          </Link>
          <Link
            href="/berita"
            className="y-focus inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
          >
            <ArrowLeft size={13} /> Semua Berita
          </Link>
        </div>
      </header>

      {/* BREADCRUMB */}
      <nav className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <ol className="flex items-center gap-1.5 text-xs text-[var(--y-text-mute)]">
          <li>
            <Link href="/" className="inline-flex items-center gap-1 hover:text-[var(--y-text)]">
              <Home size={12} /> Beranda
            </Link>
          </li>
          <li><ChevronRight size={11} /></li>
          <li>
            <Link href="/berita" className="hover:text-[var(--y-text)]">Berita</Link>
          </li>
          <li><ChevronRight size={11} /></li>
          <li className="truncate font-semibold text-[var(--y-text-dim)]">
            {article.category || "Artikel"}
          </li>
        </ol>
      </nav>

      {/* ARTICLE */}
      <article className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* HEADER ARTICLE */}
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 24 }}
        >
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            {article.category && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-2.5 py-1 font-semibold text-[var(--y-primary)]">
                <Tag size={11} /> {article.category}
              </span>
            )}
            {article.published_at && (
              <span className="inline-flex items-center gap-1 text-[var(--y-text-dim)]">
                <Calendar size={12} /> {formatDateLong(article.published_at)}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[var(--y-text-mute)]">
              <Clock size={12} /> {minutes} menit baca
            </span>
          </div>

          <h1 className="mb-4 text-2xl font-extrabold leading-tight tracking-tight text-[var(--y-text)] sm:text-3xl lg:text-4xl">
            {article.title}
          </h1>

          {article.summary && (
            <p className="mb-6 text-base leading-relaxed text-[var(--y-text-dim)] sm:text-lg">
              {article.summary}
            </p>
          )}
        </motion.header>

        {/* HERO IMAGE */}
        {article.thumbnail_url && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mb-8 overflow-hidden rounded-3xl border border-[var(--y-border)] shadow-lg"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.thumbnail_url}
              alt={article.title}
              className="aspect-video w-full object-cover"
            />
          </motion.div>
        )}

        {/* CONTENT — dua kolom: konten + sidebar */}
        <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
          {/* KONTEN */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15 }}
            className="y-glass-strong rounded-3xl border border-[var(--y-border)] p-6 sm:p-8"
          >
            <div
              className="prose prose-sm max-w-none space-y-4 text-[15px] leading-relaxed text-[var(--y-text-dim)] sm:text-base [&_a]:text-[var(--y-primary)] [&_a]:underline [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-[var(--y-text)] [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-[var(--y-text)] [&_p]:mb-4 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--y-primary)] [&_blockquote]:pl-4 [&_blockquote]:italic [&_img]:rounded-xl [&_img]:my-4"
              dangerouslySetInnerHTML={{ __html: article.content }}
            />

            {/* FOOTER */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--y-border)] pt-5">
              {article.source && (
                <div className="text-xs text-[var(--y-text-mute)]">
                  Sumber:{" "}
                  <span className="font-semibold text-[var(--y-text)]">
                    {article.source}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={share}
                  className="y-focus inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
                >
                  {copied ? <Check size={13} /> : <Share2 size={13} />}
                  {copied ? "Tautan Disalin" : "Bagikan"}
                </button>
                {article.source_url && (
                  <a
                    href={article.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="y-gradient-brand y-glow-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white transition-all hover:-translate-y-0.5"
                  >
                    <ExternalLink size={13} /> Baca Sumber Asli
                  </a>
                )}
              </div>
            </div>
          </motion.div>

          {/* SIDEBAR */}
          <motion.aside
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="space-y-4"
          >
            <div className="y-glass-strong rounded-2xl border border-[var(--y-border)] p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--y-text)]">
                <Globe2 size={14} className="text-[var(--y-primary)]" />
                Informasi Artikel
              </div>
              <dl className="space-y-3 text-xs">
                {article.category && (
                  <div>
                    <dt className="text-[var(--y-text-mute)]">Kategori</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--y-text)]">{article.category}</dd>
                  </div>
                )}
                {article.published_at && (
                  <div>
                    <dt className="text-[var(--y-text-mute)]">Terbit</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--y-text)]">
                      {formatDateID(article.published_at)}
                    </dd>
                  </div>
                )}
                {article.source && (
                  <div>
                    <dt className="text-[var(--y-text-mute)]">Sumber</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--y-text)]">{article.source}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-[var(--y-text-mute)]">Waktu baca</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--y-text)]">{minutes} menit</dd>
                </div>
              </dl>
            </div>

            <div className="y-glass-strong rounded-2xl border border-[var(--y-border)] p-5">
              <div className="mb-2 text-sm font-bold text-[var(--y-text)]">
                Kembali Jelajahi
              </div>
              <p className="mb-3 text-xs text-[var(--y-text-dim)]">
                Lihat berita DPRD lainnya di halaman arsip publik.
              </p>
              <Link
                href="/berita"
                className="y-focus inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
              >
                <Newspaper size={13} /> Semua Berita
              </Link>
            </div>
          </motion.aside>
        </div>
      </article>

      {/* FOOTER */}
      <footer className="mt-8 border-t border-[var(--y-border)] bg-[var(--y-bg)]/40">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="flex items-center gap-2.5">
              <div className="y-gradient-brand grid h-7 w-7 place-items-center rounded-lg">
                <Cloud size={14} className="text-white" fill="currentColor" />
              </div>
              <div className="text-sm font-semibold text-[var(--y-text)]">
                DPRD<span className="y-gradient-text">Cloud</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--y-text-mute)]">
              <Link href="/privacy" className="hover:text-[var(--y-text)]">Kebijakan Privasi</Link>
              <span>·</span>
              <Link href="/terms" className="hover:text-[var(--y-text)]">Syarat &amp; Ketentuan</Link>
              <span>·</span>
              <span>© {new Date().getFullYear()} DPRD Cloud</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}