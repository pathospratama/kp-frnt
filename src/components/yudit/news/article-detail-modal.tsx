// src/components/yudit/news/article-detail-modal.tsx
"use client";

import { useEffect, useState } from "react";
import { ExternalLink, X } from "lucide-react";

import type { DprdMember, NewsArticleRow } from "@/lib/news/types";
import {
  formatArticleHtml,
  formatDateWib,
  getArticleFullContent,
  normalizeSentiment,
  resolveArticleImageUrl,
  safeHttpUrl,
} from "@/lib/news/validation";
import { formatMemberDisplayName } from "@/lib/yudit/utils";

interface ArticleDetailModalProps {
  article: NewsArticleRow | null;
  members: DprdMember[];
  sourceName: string;
  onClose: () => void;
}

function SentimentBadge({ article }: { article: NewsArticleRow }) {
  const s = normalizeSentiment(article);
  const cls =
    s === "positive"
      ? "bg-[rgba(16,185,129,0.15)] text-[#10b981]"
      : s === "negative"
        ? "bg-[rgba(239,68,68,0.15)] text-[var(--y-danger)]"
        : "bg-[var(--y-bg-elev-2)] text-[var(--y-text-dim)]";
  const label =
    s === "positive" ? "Positif" : s === "negative" ? "Negatif" : "Netral";
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {label}
    </span>
  );
}

export function ArticleDetailModal({
  article,
  members,
  sourceName,
  onClose,
}: ArticleDetailModalProps) {
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    setHeroFailed(false);
  }, [article?.id]);

  useEffect(() => {
    if (!article) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handler);
    };
  }, [article, onClose]);

  if (!article) return null;

  const heroUrl = resolveArticleImageUrl(article);
  const fullText = getArticleFullContent(article);
  const bodyHtml = formatArticleHtml(fullText);
  const safeUrl = safeHttpUrl(article.canonical_url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail artikel: ${article.title}`}
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="y-glass-strong relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--y-border)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--y-border)] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[var(--y-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--y-primary)]">
              {sourceName}
            </span>
            <SentimentBadge article={article} />
            {article.curation_status === "DISCARDED" && (
              <span className="rounded-full bg-[rgba(239,68,68,0.15)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--y-danger)]">
                Discarded
              </span>
            )}
            <span className="text-[11px] text-[var(--y-text-mute)]">
              {formatDateWib(article.published_at)} WIB
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--y-text-dim)] hover:bg-[var(--y-bg-hover)] hover:text-[var(--y-text)]"
            aria-label="Tutup modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scroll area */}
        <div className="flex-1 overflow-y-auto">
          {heroUrl && !heroFailed && (
            <img
              src={heroUrl}
              alt={article.title}
              className="max-h-[350px] w-full border-b border-[var(--y-border)] object-cover"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
            />
          )}

          <h2 className="px-6 pb-2 pt-5 text-xl font-extrabold leading-snug tracking-tight text-[var(--y-text)]">
            {article.title}
          </h2>

          {article.author && (
            <div className="px-6 pb-3 text-[12px] text-[var(--y-text-mute)]">
              Penulis: {article.author}
            </div>
          )}

          {members.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-b border-[var(--y-border)] px-6 pb-4">
              {members.map((m) => (
                <span
                  key={m.id}
                  className="rounded-full bg-[var(--y-bg-elev-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--y-text-dim)]"
                >
                  👤 {formatMemberDisplayName(m)}
                </span>
              ))}
            </div>
          )}

          <div
            className="article-body max-w-[72ch] px-6 pb-7 pt-5 text-[15px] leading-[1.8] text-[var(--y-text)] [&_blockquote.article-quote]:my-5 [&_blockquote.article-quote]:rounded-r-xl [&_blockquote.article-quote]:border-l-4 [&_blockquote.article-quote]:border-[var(--y-primary)] [&_blockquote.article-quote]:bg-[var(--y-bg-elev-2)] [&_blockquote.article-quote]:px-4 [&_blockquote.article-quote]:py-3 [&_blockquote.article-quote]:italic [&_p]:mb-4 [&_p:last-child]:mb-0 [&_.article-byline-end]:mt-5 [&_.article-byline-end]:text-[12px] [&_.article-byline-end]:font-semibold [&_.article-byline-end]:text-[var(--y-text-mute)] [&_.article-dateline]:font-bold [&_.article-dateline]:text-[var(--y-primary)] [&_.article-lead]:text-[15.5px]"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--y-border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-4 text-[13px] font-semibold text-[var(--y-text-dim)] hover:border-[var(--y-primary)] hover:text-[var(--y-text)]"
          >
            Tutup
          </button>
          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="y-gradient-brand y-glow-primary inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold text-white transition-all hover:-translate-y-0.5"
            >
              Baca di Portal Asli
              <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}