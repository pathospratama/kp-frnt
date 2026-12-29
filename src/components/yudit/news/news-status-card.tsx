// src/components/yudit/news/news-status-card.tsx
"use client";

import {
  AlertTriangle,
  CalendarClock,
  Clock,
  FileText,
  Loader2,
  Newspaper,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import { SCRAPE_SCHEDULE_LABEL } from "@/lib/news/schedule";
import type { ScrapeStatus } from "@/lib/news/types";
import { formatDateWib } from "@/lib/news/validation";

export interface NewsKpi {
  activeArticles: number;
  publishedCount: number;
  manualCount?: number;
  manualPublishedCount?: number;
  totalArchive: number;
  pendingReviewCount?: number;
  discardedCount?: number;
  totalMembers: number;
  dprdCount: number;
  asnCount: number;
  dominantLabel: string;
  dominantPct: string;
  posCount: number;
  neuCount: number;
  negCount: number;
}

interface NewsStatusCardProps {
  status: ScrapeStatus | null;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  kpi?: NewsKpi;
  sourcesCount?: number;
  totalArticles?: number;
}

function Metric({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  icon: typeof Clock;
  tone?: "default" | "primary" | "success" | "warning" | "danger";
}) {
  const toneClass = {
    default: "border-[var(--y-border)] bg-[var(--y-bg-elev-2)]/60",
    primary: "border-[rgba(59,130,246,0.3)] bg-[rgba(59,130,246,0.08)]",
    success: "border-[rgba(16,185,129,0.3)] bg-[rgba(16,185,129,0.08)]",
    warning: "border-[rgba(245,158,11,0.3)] bg-[rgba(245,158,11,0.08)]",
    danger: "border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.08)]",
  }[tone];

  return (
    <div className={`rounded-xl border p-3 ${toneClass}`}>
      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
        <Icon size={12} />
        {label}
      </div>
      <div className="truncate text-sm font-bold text-[var(--y-text)]">
        {value}
      </div>
    </div>
  );
}

function KpiSkeletonCard() {
  return (
    <div className="y-glass rounded-2xl border border-[var(--y-border)] p-4 sm:p-5">
      <div className="mb-2 h-3 w-24 animate-pulse rounded bg-[var(--y-bg-elev-2)]" />
      <div className="mb-2 h-8 w-20 animate-pulse rounded bg-[var(--y-bg-elev-2)]" />
      <div className="h-3 w-32 animate-pulse rounded bg-[var(--y-bg-elev-2)]" />
    </div>
  );
}

function getRunStatusBadge(runStatus: string | undefined, isStale: boolean) {
  if (isStale) {
    return {
      label: "Log Run Tertinggal",
      cls: "border-[rgba(245,158,11,0.35)] bg-[rgba(245,158,11,0.12)] text-[#f59e0b]",
    };
  }
  switch (runStatus) {
    case "success":
      return {
        label: "Otomatis • Sukses",
        cls: "border-[rgba(16,185,129,0.25)] bg-[rgba(16,185,129,0.1)] text-[#10b981]",
      };
    case "partial":
      return {
        label: "Otomatis • Partial",
        cls: "border-[rgba(245,158,11,0.3)] bg-[rgba(245,158,11,0.1)] text-[#f59e0b]",
      };
    case "running":
      return {
        label: "Sedang Berjalan",
        cls: "border-[rgba(59,130,246,0.3)] bg-[rgba(59,130,246,0.1)] text-[var(--y-primary)]",
      };
    case "failed":
      return {
        label: "Gagal",
        cls: "border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.1)] text-[var(--y-danger)]",
      };
    default:
      return {
        label: "Otomatis",
        cls: "border-[rgba(16,185,129,0.25)] bg-[rgba(16,185,129,0.1)] text-[#10b981]",
      };
  }
}

export function NewsStatusCard({
  status,
  loading,
  error,
  onRetry,
  kpi,
  sourcesCount = 0,
  totalArticles = 0,
}: NewsStatusCardProps) {
  if (loading && !kpi) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <KpiSkeletonCard />
          <KpiSkeletonCard />
          <KpiSkeletonCard />
        </div>
        <div className="y-glass rounded-2xl border border-[var(--y-border)] p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[rgba(239,68,68,0.12)]">
              <Newspaper size={17} className="text-[var(--y-primary)]" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--y-text)]">
                Status Berita
              </div>
              <div className="text-[11px] text-[var(--y-text-mute)]">
                Memuat status scraping…
              </div>
            </div>
            <Loader2
              size={16}
              className="ml-auto animate-spin text-[var(--y-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-[66px] animate-pulse rounded-xl bg-[var(--y-bg-elev-2)]"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error && !kpi) {
    return (
      <div className="rounded-2xl border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)] p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle
            size={18}
            className="mt-0.5 shrink-0 text-[var(--y-danger)]"
          />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-[var(--y-text)]">
              Status Berita gagal dimuat
            </div>
            <div className="mt-0.5 break-words text-[12px] text-[var(--y-text-dim)]">
              {error}
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-[12px] font-semibold text-[var(--y-text-dim)] transition-colors hover:border-[var(--y-primary)] hover:text-[var(--y-text)]"
            >
              <RefreshCw size={13} />
              Coba lagi
            </button>
          )}
        </div>
      </div>
    );
  }

  const lastRun = status?.lastRun ?? null;
  const lastRunTimestamp = lastRun?.finished_at ?? lastRun?.started_at ?? null;
  const isStale = Boolean(status?.isRunLogStale);
  const displayLastSync = isStale
    ? (status?.lastArticleAt ?? lastRunTimestamp)
    : (lastRunTimestamp ?? status?.lastArticleAt ?? null);
  const syncLabel = isStale ? "Artikel terakhir masuk" : "Terakhir scraping";
  const badge = getRunStatusBadge(lastRun?.status, isStale);

  const manualCount = kpi?.manualCount ?? status?.manualCount ?? 0;
  const pendingReviewCount = kpi?.pendingReviewCount ?? 0;
  const discardedCount = kpi?.discardedCount ?? 0;

  return (
    <div className="space-y-4" aria-live="polite">
      {kpi && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="y-glass rounded-2xl border border-[var(--y-border)] p-4 sm:p-5">
            <div className="mb-2 flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-[rgba(59,130,246,0.12)]">
                <FileText size={15} className="text-[var(--y-primary)]" />
              </div>
              <span className="text-[11px] font-semibold text-[var(--y-text-dim)]">
                Total Artikel
              </span>
            </div>
            <div className="text-3xl font-extrabold tracking-tight text-[var(--y-text)]">
              {kpi.totalArchive.toLocaleString("id-ID")}
            </div>
            <div className="mt-1 text-[11px] text-[var(--y-text-mute)]">
              {kpi.publishedCount.toLocaleString("id-ID")} terbit
              {" • "}
              {pendingReviewCount.toLocaleString("id-ID")} review
              {" • "}
              {discardedCount.toLocaleString("id-ID")} discarded
              {manualCount > 0
                ? ` • ${manualCount.toLocaleString("id-ID")} manual`
                : ""}
            </div>
          </div>

          <div className="y-glass rounded-2xl border border-[var(--y-border)] p-4 sm:p-5">
            <div className="mb-2 flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-[rgba(16,185,129,0.12)]">
                <Users size={15} className="text-[#10b981]" />
              </div>
              <span className="text-[11px] font-semibold text-[var(--y-text-dim)]">
                Anggota DPRD & Sekretariat
              </span>
            </div>
            <div className="text-3xl font-extrabold tracking-tight text-[var(--y-text)]">
              {kpi.totalMembers.toLocaleString("id-ID")}
            </div>
            <div className="mt-1 text-[11px] text-[var(--y-text-mute)]">
              {kpi.dprdCount} anggota dewan • {kpi.asnCount} sekretariat
            </div>
          </div>

          <div className="y-glass rounded-2xl border border-[var(--y-border)] p-4 sm:p-5">
            <div className="mb-2 flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-[rgba(245,158,11,0.12)]">
                <TrendingUp size={15} className="text-[#f59e0b]" />
              </div>
              <span className="text-[11px] font-semibold text-[var(--y-text-dim)]">
                Sentimen Dominan
              </span>
            </div>
            <div className="text-3xl font-extrabold tracking-tight text-[var(--y-text)]">
              {kpi.dominantLabel} ({kpi.dominantPct}%)
            </div>
            <div className="mt-1 text-[11px] text-[var(--y-text-mute)]">
              Positif {kpi.posCount.toLocaleString("id-ID")} • Netral{" "}
              {kpi.neuCount.toLocaleString("id-ID")} • Negatif{" "}
              {kpi.negCount.toLocaleString("id-ID")}
            </div>
          </div>
        </div>
      )}

      <div className="y-glass rounded-2xl border border-[var(--y-border)] p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[rgba(239,68,68,0.12)]">
              <Newspaper size={17} className="text-[var(--y-primary)]" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--y-text)]">
                Status Scraping
              </div>
              <div className="text-[11px] text-[var(--y-text-mute)]">
                {SCRAPE_SCHEDULE_LABEL}
              </div>
            </div>
          </div>
          <span
            className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${badge.cls}`}
          >
            {badge.label}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label={syncLabel}
            value={formatDateWib(displayLastSync)}
            icon={Clock}
            tone={isStale ? "warning" : "default"}
          />
          <Metric
            label="Berikutnya"
            value={formatDateWib(status?.nextRunAt)}
            icon={CalendarClock}
          />
          <Metric
            label="Sumber media"
            value={sourcesCount.toLocaleString("id-ID")}
            icon={FileText}
            tone="primary"
          />
          <Metric
            label="Total artikel"
            value={totalArticles.toLocaleString("id-ID")}
            icon={Newspaper}
            tone="success"
          />
        </div>

        {!isStale &&
          lastRun &&
          (lastRun.articles_saved != null ||
            lastRun.duration_seconds != null) && (
            <div className="mt-3 text-[11px] text-[var(--y-text-mute)]">
              Run terakhir: tersimpan{" "}
              <strong className="text-[var(--y-text-dim)]">
                {(lastRun.articles_saved ?? lastRun.inserted ?? 0).toLocaleString("id-ID")}
              </strong>{" "}
              artikel
              {lastRun.duration_seconds != null
                ? ` • durasi ${Math.round(lastRun.duration_seconds)} dtk`
                : ""}
              {lastRun.sources_total != null
                ? ` • sumber OK ${lastRun.sources_ok ?? 0}/${lastRun.sources_total}`
                : ""}
            </div>
          )}

        {isStale && lastRunTimestamp && (
          <div className="mt-3 rounded-xl border border-[rgba(245,158,11,0.3)] bg-[rgba(245,158,11,0.08)] p-3 text-[12px] text-[var(--y-text-dim)]">
            <span className="font-semibold text-[#f59e0b]">
              Catatan log scraper:
            </span>{" "}
            Entri terakhir di tabel <code>scrape_runs</code> tercatat{" "}
            <strong>{formatDateWib(lastRunTimestamp)}</strong> (status:{" "}
            {lastRun?.status}
            {lastRun?.articles_saved != null
              ? `, ${lastRun.articles_saved} artikel`
              : ""}
            ), sementara artikel hasil scrape terbaru masuk hingga{" "}
            <strong>{formatDateWib(status?.lastArticleAt)}</strong>. Pastikan
            pipeline GitHub Actions juga menulis log ke tabel{" "}
            <code>scrape_runs</code>.
          </div>
        )}

        {status?.runError && (
          <div className="mt-3 rounded-xl border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.08)] p-3 text-[12px] text-[var(--y-text-dim)]">
            <span className="font-semibold text-[var(--y-danger)]">
              Gagal membaca <code>scrape_runs</code>:
            </span>{" "}
            {status.runError}
          </div>
        )}

        {(lastRun?.error || lastRun?.error_message) && (
          <div className="mt-3 rounded-xl border border-[rgba(245,158,11,0.3)] bg-[rgba(245,158,11,0.08)] p-3 text-[12px] text-[var(--y-text-dim)]">
            <span className="font-semibold text-[#f59e0b]">
              Error run terakhir:
            </span>{" "}
            {lastRun.error ?? lastRun.error_message}
          </div>
        )}
      </div>
    </div>
  );
}