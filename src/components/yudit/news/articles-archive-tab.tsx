// src/components/yudit/news/articles-archive-tab.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArticleDetailModal } from "@/components/yudit/news/article-detail-modal";
import {
  formatDateWib,
  getArticleExcerpt,
  normalizeSentiment,
  resolveArticleImageUrl,
  safeHttpUrl,
} from "@/lib/news/validation";
import type {
  ArticleFilter,
  DprdMember,
  MediaSource,
  NewsArticleRow,
} from "@/lib/news/types";
import { formatMemberDisplayName } from "@/lib/yudit/utils";

interface ArticlesArchiveTabProps {
  articles: NewsArticleRow[];
  members: DprdMember[];
  memberCountsMap: Map<string, number>;
  sourcesMap: Map<string, MediaSource>;
  articleMemberMap: Map<string, { member: DprdMember }[]>;
  selectedMemberId: string;
  onSelectMemberId: (memberId: string) => void;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}

const PAGE_SIZE = 12;

function getSourceDomain(
  art: NewsArticleRow,
  sourcesMap: Map<string, MediaSource>,
): string {
  const src = sourcesMap.get(String(art.source_id));
  if (src?.domain) {
    return src.domain.replace(/^https?:\/\//i, "").replace(/^www\./, "");
  }
  const safeUrl = safeHttpUrl(art.canonical_url);
  if (safeUrl) {
    try {
      return new URL(safeUrl).hostname.replace(/^www\./, "");
    } catch {
      /* ignore */
    }
  }
  return "";
}

function getSourceLabel(
  art: NewsArticleRow,
  sourcesMap: Map<string, MediaSource>,
): string {
  const src = sourcesMap.get(String(art.source_id));
  if (src) return src.name;
  const dom = getSourceDomain(art, sourcesMap);
  return dom || "Portal Berita";
}

/**
 * Cek apakah URL gambar valid untuk di-render.
 * Skip URL yang mengandung literal `[redacted]` atau `%5Bredacted%5D` —
 * ini adalah data rusak dari bug backend upload lama.
 */
function isRenderableImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/%5Bredacted%5D|\[redacted\]/i.test(trimmed)) return false;
  return true;
}

function ArticleThumbnail({
  article,
  sourcesMap,
}: {
  article: NewsArticleRow;
  sourcesMap: Map<string, MediaSource>;
}) {
  const rawImgUrl = resolveArticleImageUrl(article);
  // Skip URL yang mengandung [redacted] literal — bug backend lama
  const imgUrl = isRenderableImageUrl(rawImgUrl) ? rawImgUrl : "";

  const sourceName = getSourceLabel(article, sourcesMap);
  const domain = getSourceDomain(article, sourcesMap);
  const srcObj = sourcesMap.get(String(article.source_id));
  const logoUrl =
    safeHttpUrl(srcObj?.logo_url) ||
    (domain
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`
      : null);

  const [imgFailed, setImgFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  if (imgUrl && !imgFailed) {
    return (
      <img
        src={imgUrl}
        alt={article.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--y-bg-elev-2)] p-4 text-center">
      {logoUrl && !logoFailed ? (
        <img
          src={logoUrl}
          alt={sourceName}
          className="h-10 w-10 rounded-lg bg-white object-contain p-1.5 shadow-sm"
          onError={() => setLogoFailed(true)}
        />
      ) : (
        <Newspaper size={26} className="text-[var(--y-text-mute)]" />
      )}
      <span className="text-[12px] font-semibold text-[var(--y-text-dim)]">
        {sourceName}
      </span>
      {domain && (
        <span className="text-[10px] text-[var(--y-text-mute)]">{domain}</span>
      )}
    </div>
  );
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
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}
    >
      {label}
    </span>
  );
}

export function ArticlesArchiveTab({
  articles,
  members,
  memberCountsMap,
  sourcesMap,
  articleMemberMap,
  selectedMemberId,
  onSelectMemberId,
  loading,
  error,
  onRetry,
}: ArticlesArchiveTabProps) {
  const topRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<NewsArticleRow | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sentiment, setSentiment] = useState<ArticleFilter["sentiment"]>("");
  const [curationStatus, setCurationStatus] =
    useState<ArticleFilter["curationStatus"]>("ALL");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [selectedMemberId]);

  const sortedMembers = useMemo(
    () =>
      [...members].sort((a, b) => {
        const diff =
          (memberCountsMap.get(String(b.id)) ?? 0) -
          (memberCountsMap.get(String(a.id)) ?? 0);
        if (diff !== 0) return diff;
        return Number(a.id) - Number(b.id);
      }),
    [members, memberCountsMap],
  );

  const filteredArticles = useMemo(() => {
    const result = articles.filter((art) => {
      if (curationStatus === "ACTIVE_DEFAULT") {
        if (art.curation_status === "DISCARDED") return false;
      } else if (curationStatus === "PUBLISHED_ONLY") {
        if (
          art.curation_status !== "AUTO_PUBLISHED" &&
          art.curation_status !== "MANUAL_PUBLISHED"
        ) {
          return false;
        }
      } else if (curationStatus !== "ALL") {
        if (art.curation_status !== curationStatus) return false;
      }

      if (sentiment && normalizeSentiment(art) !== sentiment) {
        return false;
      }

      if (selectedMemberId) {
        const mentioned = articleMemberMap.get(String(art.id)) || [];
        if (!mentioned.some((x) => String(x.member.id) === selectedMemberId)) {
          return false;
        }
      }

      if (debouncedSearch) {
        const sourceLabel = getSourceLabel(art, sourcesMap).toLowerCase();
        const haystack = [
          art.title,
          art.excerpt,
          art.summary,
          art.description,
          art.content_clean,
          art.content,
          art.author,
          sourceLabel,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(debouncedSearch)) return false;
      }

      return true;
    });

    return result.sort((a, b) => {
      const ta = a.published_at ? new Date(a.published_at).getTime() : NaN;
      const tb = b.published_at ? new Date(b.published_at).getTime() : NaN;
      const validA = !Number.isNaN(ta);
      const validB = !Number.isNaN(tb);
      if (validA && validB) return tb - ta;
      if (validA) return -1;
      if (validB) return 1;
      return String(b.id).localeCompare(String(a.id));
    });
  }, [
    articles,
    curationStatus,
    sentiment,
    selectedMemberId,
    debouncedSearch,
    articleMemberMap,
    sourcesMap,
  ]);

  const total = filteredArticles.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredArticles.slice(start, start + PAGE_SIZE);
  }, [filteredArticles, safePage]);

  const goToPage = (nextPage: number) => {
    setPage(nextPage);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedSearch(searchInput.trim().toLowerCase());
    setPage(1);
  };

  const handleReset = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSentiment("");
    setCurationStatus("ALL");
    onSelectMemberId("");
    setPage(1);
  };

  return (
    <div ref={topRef} className="space-y-4">
      {/* Filter bar */}
      <div className="y-glass flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--y-border)] p-3">
        <form
          onSubmit={handleSearchSubmit}
          className="flex min-w-[200px] flex-1 items-center gap-2"
        >
          <div className="relative flex-1">
            <Search
              size={14}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--y-text-mute)]"
            />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari judul, isi berita, atau media…"
              className="h-9 border-[var(--y-border)] bg-[var(--y-bg-elev-2)] pl-8 text-[12px] text-[var(--y-text)]"
            />
          </div>
        </form>

        <Select
          value={selectedMemberId || "ALL"}
          onValueChange={(v) => {
            onSelectMemberId(v === "ALL" ? "" : v);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-9 w-[210px] border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[12px] text-[var(--y-text)]">
            <SelectValue placeholder="Semua Anggota" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Anggota DPRD / ASN</SelectItem>
            {sortedMembers.map((m) => (
              <SelectItem key={m.id} value={String(m.id)}>
                {formatMemberDisplayName(m)} (
                {memberCountsMap.get(String(m.id)) ?? 0})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={sentiment || "ALL"}
          onValueChange={(v) => {
            setSentiment(
              v === "ALL" ? "" : (v as ArticleFilter["sentiment"]),
            );
            setPage(1);
          }}
        >
          <SelectTrigger className="h-9 w-[145px] border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[12px] text-[var(--y-text)]">
            <SelectValue placeholder="Semua Sentimen" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Sentimen</SelectItem>
            <SelectItem value="positive">Positif</SelectItem>
            <SelectItem value="neutral">Netral</SelectItem>
            <SelectItem value="negative">Negatif</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={curationStatus}
          onValueChange={(v) => {
            setCurationStatus(v as ArticleFilter["curationStatus"]);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-9 w-[220px] border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[12px] text-[var(--y-text)]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">
              Semua Termasuk Discarded ({articles.length})
            </SelectItem>
            <SelectItem value="ACTIVE_DEFAULT">Berita Aktif</SelectItem>
            <SelectItem value="PUBLISHED_ONLY">Sudah Terbit</SelectItem>
            <SelectItem value="PENDING_REVIEW">Menunggu Review</SelectItem>
          </SelectContent>
        </Select>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex h-9 items-center rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-[12px] font-semibold text-[var(--y-text-dim)] hover:border-[var(--y-primary)] hover:text-[var(--y-text)]"
        >
          Reset
        </button>
      </div>

      {/* Content */}
      {error && articles.length === 0 ? (
        <div className="rounded-2xl border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)] p-5">
          <div className="flex items-start gap-3">
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0 text-[var(--y-danger)]"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[var(--y-text)]">
                Gagal memuat artikel
              </div>
              <p className="mt-0.5 break-words text-[12px] text-[var(--y-text-dim)]">
                {error}
              </p>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-[12px] font-semibold text-[var(--y-text-dim)]"
              >
                <RefreshCw size={13} />
                Coba lagi
              </button>
            )}
          </div>
        </div>
      ) : loading && articles.length === 0 ? (
        <div className="y-glass grid min-h-[200px] place-items-center rounded-2xl border border-[var(--y-border)]">
          <span className="inline-flex items-center gap-2 text-[12px] text-[var(--y-text-mute)]">
            <Loader2 size={15} className="animate-spin" />
            Memuat berita terbaru…
          </span>
        </div>
      ) : pageItems.length === 0 ? (
        <div className="y-glass grid min-h-[200px] place-items-center rounded-2xl border border-[var(--y-border)] p-6 text-center">
          <div>
            <Newspaper
              size={28}
              className="mx-auto mb-2 text-[var(--y-text-mute)]"
            />
            <p className="text-[13px] font-semibold text-[var(--y-text)]">
              Tidak ditemukan berita
            </p>
            <p className="mt-1 text-[11px] text-[var(--y-text-mute)]">
              Coba ubah filter atau kata kunci pencarian.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pageItems.map((art) => {
              const sourceName = getSourceLabel(art, sourcesMap);
              const summary = getArticleExcerpt(art, 155);
              const safeUrl = safeHttpUrl(art.canonical_url);
              const mentioned = articleMemberMap.get(String(art.id)) || [];

              return (
                <article
                  key={String(art.id)}
                  className="y-glass flex flex-col overflow-hidden rounded-2xl border border-[var(--y-border)] transition-all hover:-translate-y-0.5 hover:border-[rgba(59,130,246,0.35)] hover:shadow-lg"
                >
                  <div className="relative h-[170px] overflow-hidden border-b border-[var(--y-border)] bg-[var(--y-bg-elev-2)]">
                    <ArticleThumbnail
                      key={`${art.id}:${resolveArticleImageUrl(art)}`}
                      article={art}
                      sourcesMap={sourcesMap}
                    />
                  </div>

                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--y-text-mute)]">
                      <span className="truncate font-semibold text-[var(--y-primary)]">
                        {sourceName}
                      </span>
                      <span className="shrink-0">
                        {formatDateWib(art.published_at, {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDetail(art)}
                      className="line-clamp-3 text-left text-[14px] font-bold leading-snug text-[var(--y-text)] hover:text-[var(--y-primary)]"
                    >
                      {art.title}
                    </button>

                    <p className="line-clamp-3 text-[12px] leading-relaxed text-[var(--y-text-dim)]">
                      {summary}
                    </p>

                    <div className="mt-auto flex flex-wrap gap-1 pt-1">
                      {mentioned.length > 0 ? (
                        <>
                          {mentioned.slice(0, 2).map((item) => (
                            <span
                              key={String(item.member.id)}
                              className="rounded-full bg-[var(--y-bg-elev-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--y-text-dim)]"
                            >
                              👤 {item.member.full_name}
                            </span>
                          ))}
                          {mentioned.length > 2 && (
                            <span className="rounded-full bg-[var(--y-bg-elev-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--y-text-mute)]">
                              +{mentioned.length - 2} lainnya
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="rounded-full bg-[var(--y-bg-elev-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--y-text-mute)]">
                          🏛️ Kelembagaan DPRD
                        </span>
                      )}
                      {art.curation_status === "DISCARDED" && (
                        <span className="rounded-full bg-[rgba(239,68,68,0.15)] px-2 py-0.5 text-[10px] font-semibold text-[var(--y-danger)]">
                          Discarded
                        </span>
                      )}
                      {art.curation_status === "PENDING_REVIEW" && (
                        <span className="rounded-full bg-[rgba(245,158,11,0.15)] px-2 py-0.5 text-[10px] font-semibold text-[#f59e0b]">
                          Review
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--y-border)] px-4 py-2.5">
                    <SentimentBadge article={art} />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetail(art)}
                        className="inline-flex h-7 items-center rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-2.5 text-[11px] font-semibold text-[var(--y-text-dim)] hover:border-[var(--y-primary)] hover:text-[var(--y-text)]"
                      >
                        Ringkasan
                      </button>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-[var(--y-text-dim)] hover:text-[var(--y-primary)]"
                        >
                          Sumber <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => goToPage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              className="inline-flex h-8 items-center rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-[12px] font-semibold text-[var(--y-text-dim)] hover:border-[var(--y-primary)] hover:text-[var(--y-text)] disabled:pointer-events-none disabled:opacity-40"
            >
              ← Sebelumnya
            </button>
            <span className="text-[12px] font-semibold text-[var(--y-text-dim)]">
              Halaman {safePage} / {totalPages} ({total.toLocaleString("id-ID")}{" "}
              berita)
            </span>
            <button
              type="button"
              onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              className="inline-flex h-8 items-center rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-[12px] font-semibold text-[var(--y-text-dim)] hover:border-[var(--y-primary)] hover:text-[var(--y-text)] disabled:pointer-events-none disabled:opacity-40"
            >
              Berikutnya →
            </button>
          </div>
        </>
      )}

      {detail && (
        <ArticleDetailModal
          key={String(detail.id)}
          article={detail}
          members={(articleMemberMap.get(String(detail.id)) || []).map(
            (x) => x.member,
          )}
          sourceName={getSourceLabel(detail, sourcesMap)}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}