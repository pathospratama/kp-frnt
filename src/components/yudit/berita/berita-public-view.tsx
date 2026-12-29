// src/components/yudit/berita/berita-public-view.tsx
"use client";

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cloud, Search, Calendar, Loader2, AlertCircle, X, Newspaper,
  Filter, ChevronRight, ChevronLeft, ArrowUpRight, RefreshCw, Flame,
} from "lucide-react";

const PAGE_SIZE = 18;

interface NewsItem {
  id: string | null;
  slug: string | null;
  title: string;
  summary: string;
  category: string | null;
  published_at: string | null;
  source: string | null;
  source_url: string | null;
  thumbnail_url: string | null;
}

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

function buildSlug(item: NewsItem): string {
  if (item.slug && item.slug.trim()) return item.slug.trim();
  const s = (item.title || "berita")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return s || "berita";
}

// =====================================================
// MAIN VIEW
// =====================================================
export function BeritaPublicView() {
  const router = useRouter();

  const [items, setItems] = useState<NewsItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [refreshing, setRefreshing] = useState(false);

  const [trending, setTrending] = useState<NewsItem[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const goDetail = useCallback(
    (item: NewsItem) => {
      if (!item?.id) return;
      router.push(`/berita/${encodeURIComponent(buildSlug(item))}`);
    },
    [router],
  );

  const load = useCallback(async (targetPage: number, isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const res = await fetch(
        `/api/public/news?page=${targetPage}&limit=${PAGE_SIZE}`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { items?: NewsItem[]; total?: number };
      setItems(json.items ?? []);
      setTotal(Number(json.total ?? 0));
    } catch (e) {
      setError((e as Error).message || "Gagal memuat berita.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setTrendingLoading(true);
        const res = await fetch("/api/public/news/trending?limit=7", {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { items?: NewsItem[] };
        if (!cancelled) setTrending(json.items ?? []);
      } catch {
        if (!cancelled) setTrending([]);
      } finally {
        if (!cancelled) setTrendingLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    load(page);
  }, [page, load]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) if (it.category) set.add(it.category);
    return Array.from(set).sort();
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (category !== "all" && it.category !== category) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        (it.summary ?? "").toLowerCase().includes(q) ||
        (it.source ?? "").toLowerCase().includes(q) ||
        (it.category ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, query, category]);

  useEffect(() => {
    setPage(1);
  }, [query, category]);

  return (
    <div className="yudit-ambient min-h-screen">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-[var(--y-border)] bg-[var(--y-bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => load(page, true)}
              disabled={refreshing || loading}
              className="y-focus hidden h-9 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)] disabled:opacity-50 sm:inline-flex"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
              Muat Ulang
            </button>
            <Link
              href="/"
              className="y-focus inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
            >
              Masuk
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-[var(--y-border)]">
        <div className="pointer-events-none absolute inset-0">
          <motion.div
            aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 0.55 }} transition={{ duration: 1.2 }}
            className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[var(--y-primary)]/20 blur-3xl"
          />
          <motion.div
            aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 0.45 }} transition={{ duration: 1.2, delay: 0.2 }}
            className="absolute -right-40 top-10 h-96 w-96 rounded-full bg-[var(--y-accent)]/20 blur-3xl"
          />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 24 }}
            className="max-w-3xl"
          >
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--y-text-mute)]">
              <Newspaper size={12} className="text-[var(--y-primary)]" />
              Kabar Legislatif
            </div>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-[var(--y-text)] sm:text-4xl">
              Berita <span className="y-gradient-text">DPRD</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--y-text-dim)] sm:text-base">
              Kumpulan kabar terbaru DPRD Kabupaten Kuningan — liputan, kegiatan,
              dan informasi legislatif yang dirangkum dari berbagai sumber media.
            </p>
          </motion.div>
        </div>
      </section>

      {/* TRENDING */}
      <section className="border-b border-[var(--y-border)] bg-[var(--y-bg)]/40">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-[rgba(245,158,11,0.14)]">
                <Flame size={16} className="text-[#f59e0b]" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--y-text)]">Trending Topik</h2>
                <p className="text-[11px] text-[var(--y-text-mute)]">
                  7 artikel bergambar relevan · 1 minggu terakhir &amp; 1 minggu ke depan
                </p>
              </div>
            </div>
          </div>

          {trendingLoading ? (
            <div className="grid place-items-center py-12">
              <Loader2 size={26} className="animate-spin text-[var(--y-primary)]" />
            </div>
          ) : trending.length === 0 ? (
            <div className="rounded-2xl border border-[var(--y-border)] bg-[var(--y-bg-elev)] p-6 text-center text-sm text-[var(--y-text-dim)]">
              Belum ada artikel trending bergambar minggu ini.
            </div>
          ) : (
            <TrendingCarousel items={trending} onOpen={goDetail} />
          )}
        </div>
      </section>

      {/* FILTER */}
      <section className="border-b border-[var(--y-border)] bg-[var(--y-bg)]/40">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--y-text-mute)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari judul, ringkasan, atau sumber…"
                className="y-focus h-10 w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] pl-9 pr-3 text-sm text-[var(--y-text)] placeholder:text-[var(--y-text-mute)]"
              />
            </div>

            <div className="relative sm:w-64">
              <Filter size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--y-text-mute)]" />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="y-focus h-10 w-full appearance-none rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] pl-9 pr-8 text-sm text-[var(--y-text)]"
              >
                <option value="all">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <ChevronRight size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[var(--y-text-mute)]" />
            </div>

            {(query || category !== "all") && (
              <button
                type="button"
                onClick={() => { setQuery(""); setCategory("all"); }}
                className="y-focus inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text-dim)] transition-colors hover:bg-[var(--y-bg-hover)] hover:text-[var(--y-text)]"
              >
                <X size={13} /> Reset
              </button>
            )}
          </div>

          {!loading && !error && (
            <div className="mt-3 text-xs text-[var(--y-text-mute)]">
              Menampilkan <span className="font-semibold text-[var(--y-text)]">{filtered.length}</span> dari{" "}
              <span className="font-semibold text-[var(--y-text)]">{total}</span> artikel · Halaman {page} / {totalPages}
            </div>
          )}
        </div>
      </section>

      {/* LIST */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {loading && (
          <div className="grid place-items-center py-24">
            <div className="text-center">
              <Loader2 size={32} className="mx-auto mb-3 animate-spin text-[var(--y-primary)]" />
              <div className="text-sm text-[var(--y-text-dim)]">Memuat berita…</div>
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="grid place-items-center py-24">
            <div className="max-w-md text-center">
              <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[rgba(239,68,68,0.14)]">
                <AlertCircle size={30} className="text-[#ef4444]" />
              </div>
              <h2 className="mb-1.5 text-base font-bold text-[var(--y-text)]">Gagal Memuat Berita</h2>
              <p className="mb-5 text-sm text-[var(--y-text-dim)]">{error}</p>
              <button
                type="button"
                onClick={() => load(page)}
                className="y-gradient-brand y-glow-primary inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-all hover:-translate-y-0.5"
              >
                <RefreshCw size={14} /> Coba Lagi
              </button>
            </div>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="grid place-items-center py-24">
            <div className="max-w-md text-center">
              <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[var(--y-bg-elev)]">
                <Newspaper size={28} className="text-[var(--y-text-mute)]" />
              </div>
              <h2 className="mb-1.5 text-base font-bold text-[var(--y-text)]">Tidak Ada Berita</h2>
              <p className="text-sm text-[var(--y-text-dim)]">
                {query || category !== "all"
                  ? "Tidak ditemukan artikel yang cocok dengan filter Anda."
                  : "Belum ada berita yang dipublikasikan."}
              </p>
              {(query || category !== "all") && (
                <button
                  type="button"
                  onClick={() => { setQuery(""); setCategory("all"); }}
                  className="y-focus mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-4 text-sm font-semibold text-[var(--y-text)] hover:bg-[var(--y-bg-hover)]"
                >
                  <X size={14} /> Reset Filter
                </button>
              )}
            </div>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <motion.div layout className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {filtered.map((it, idx) => (
                <NewsCard
                  key={it.id ?? `${it.title}-${idx}`}
                  item={it}
                  onOpen={() => goDetail(it)}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}

        {!loading && !error && totalPages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="y-focus inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Sebelumnya
            </button>

            <div className="flex items-center gap-1">
              {getPageNumbers(page, totalPages).map((p, i) =>
                p === "..." ? (
                  <span key={`dot-${i}`} className="px-2 text-xs text-[var(--y-text-mute)]">…</span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p as number)}
                    className={`h-9 min-w-9 rounded-lg px-2 text-xs font-semibold transition-colors ${
                      p === page
                        ? "y-gradient-brand text-white shadow"
                        : "border border-[var(--y-border)] bg-[var(--y-bg-elev)] text-[var(--y-text)] hover:bg-[var(--y-bg-hover)]"
                    }`}
                  >
                    {p}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="y-focus inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya <ChevronRight size={14} />
            </button>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[var(--y-border)] bg-[var(--y-bg)]/40">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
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

// =====================================================
// TRENDING CAROUSEL
// =====================================================
function TrendingCarousel({
  items,
  onOpen,
}: {
  items: NewsItem[];
  onOpen: (item: NewsItem) => void;
}) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const count = items.length;

  useEffect(() => {
    if (count <= 1) return;
    if (timerRef.current) clearInterval(timerRef.current);
    if (hovered) return;
    timerRef.current = setInterval(() => setIndex((i) => (i + 1) % count), 5000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [count, hovered]);

  useEffect(() => { if (index >= count) setIndex(0); }, [count, index]);

  if (count === 0) return null;
  const goPrev = () => setIndex((i) => (i - 1 + count) % count);
  const goNext = () => setIndex((i) => (i + 1) % count);

  return (
    <div
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="y-glass-strong relative h-[460px] overflow-hidden rounded-3xl border border-[var(--y-border)] md:h-[440px]">
        <AnimatePresence initial={false} mode="sync">
          {items.map((item, i) => {
            if (i !== index) return null;
            return (
              <motion.div
                key={item.id ?? i}
                initial={{ opacity: 0, scale: 1.015 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className="absolute inset-0 grid grid-cols-1 md:grid-cols-2"
              >
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  className="relative h-44 w-full overflow-hidden bg-[var(--y-bg-elev)] md:h-full"
                  aria-label={`Baca: ${item.title}`}
                >
                  <SlideImage src={item.thumbnail_url} alt={item.title} />
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
                    <Flame size={10} className="text-[#f59e0b]" /> Trending
                  </span>
                </button>

                <div className="flex h-full flex-col justify-between p-5 sm:p-6 md:p-7">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                      {item.category && (
                        <span className="inline-flex items-center rounded-full border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-2.5 py-0.5 font-semibold text-[var(--y-primary)]">
                          {item.category}
                        </span>
                      )}
                      {item.published_at && (
                        <span className="inline-flex items-center gap-1 text-[var(--y-text-mute)]">
                          <Calendar size={12} /> {formatDateID(item.published_at)}
                        </span>
                      )}
                    </div>
                    <h3 className="mb-2 line-clamp-3 text-base font-bold leading-snug text-[var(--y-text)] sm:text-xl md:text-2xl">
                      {item.title}
                    </h3>
                    {item.summary && (
                      <p className="line-clamp-3 text-xs leading-relaxed text-[var(--y-text-dim)] sm:text-sm">
                        {item.summary}
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--y-border)] pt-3">
                    <div className="min-w-0 flex-1 truncate text-[11px] text-[var(--y-text-mute)]">
                      {item.source ? (
                        <>Sumber: <span className="font-semibold text-[var(--y-text-dim)]">{item.source}</span></>
                      ) : ("DPRD Cloud")}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpen(item)}
                      className="y-gradient-brand y-glow-primary inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-all hover:-translate-y-0.5"
                    >
                      Baca <ChevronRight size={12} />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Sebelumnya"
              className="absolute left-2 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-[var(--y-border)] bg-[var(--y-bg)]/80 text-[var(--y-text)] backdrop-blur transition-colors hover:bg-[var(--y-bg-hover)]"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Berikutnya"
              className="absolute right-2 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-[var(--y-border)] bg-[var(--y-bg)]/80 text-[var(--y-text)] backdrop-blur transition-colors hover:bg-[var(--y-bg-hover)]"
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}

        {count > 1 && (
          <div className="absolute inset-x-0 bottom-0 z-10 h-0.5 bg-[var(--y-border)]/40">
            <motion.div
              key={`${index}-${hovered}`}
              initial={{ width: "0%" }}
              animate={{ width: hovered ? "0%" : "100%" }}
              transition={{ duration: 5, ease: "linear" }}
              className="h-full bg-[var(--y-primary)]"
            />
          </div>
        )}
      </div>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Slide ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? "w-6 bg-[var(--y-primary)]" : "w-1.5 bg-[var(--y-border)] hover:bg-[var(--y-text-mute)]"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SlideImage({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="grid h-full w-full place-items-center">
        <Newspaper size={36} className="text-[var(--y-text-mute)]" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} onError={() => setFailed(true)} className="h-full w-full object-cover" />;
}

// =====================================================
// CARD
// =====================================================
function NewsCard({ item, onOpen }: { item: NewsItem; onOpen: () => void }) {
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ type: "spring", stiffness: 240, damping: 24 }}
      className="group y-glass-strong flex flex-col overflow-hidden rounded-2xl border border-[var(--y-border)] transition-all hover:-translate-y-0.5 hover:shadow-lg"
    >
      <button
        type="button"
        onClick={onOpen}
        className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--y-bg-elev)]"
        aria-label={`Baca: ${item.title}`}
      >
        {item.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.thumbnail_url}
            alt={item.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full w-full place-items-center">
            <Newspaper size={32} className="text-[var(--y-text-mute)]" />
          </div>
        )}
        {item.category && (
          <span className="absolute left-3 top-3 inline-flex items-center rounded-full border border-white/20 bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
            {item.category}
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] text-[var(--y-text-mute)]">
          <Calendar size={11} /> {formatDateID(item.published_at)}
        </div>
        <h3 className="mb-2 line-clamp-2 text-[15px] font-bold leading-snug text-[var(--y-text)] group-hover:text-[var(--y-primary)] transition-colors">
          {item.title}
        </h3>
        {item.summary && (
          <p className="mb-3 line-clamp-3 text-xs leading-relaxed text-[var(--y-text-dim)]">
            {item.summary}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--y-border)] pt-3">
          <div className="min-w-0 flex-1 truncate text-[11px] text-[var(--y-text-mute)]">
            {item.source ? (
              <>Sumber: <span className="font-semibold text-[var(--y-text-dim)]">{item.source}</span></>
            ) : ("DPRD Cloud")}
          </div>
          <button
            type="button"
            onClick={onOpen}
            className="y-focus inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-2.5 py-1 text-[11px] font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
          >
            Baca <ChevronRight size={12} />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

// =====================================================
// PAGINATION
// =====================================================
function getPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "...")[] = [];
  if (current <= 4) pages.push(1, 2, 3, 4, 5, "...", total);
  else if (current >= total - 3) pages.push(1, "...", total - 4, total - 3, total - 2, total - 1, total);
  else pages.push(1, "...", current - 1, current, current + 1, "...", total);
  return pages;
}