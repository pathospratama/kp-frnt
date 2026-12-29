// src/components/yudit/news/analytics-charts-tab.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, TrendingUp } from "lucide-react";
import type { Chart as ChartType } from "chart.js";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  DprdCommission,
  DprdFaction,
  DprdMember,
  NewsArticleRow,
  SentimentBucket,
} from "@/lib/news/types";
import {
  getDateKeyWib,
  matchesCommission,
  normalizeSentiment,
} from "@/lib/news/validation";
import { useYudit } from "@/lib/yudit/store";

interface AnalyticsChartsTabProps {
  articles: NewsArticleRow[];
  members: DprdMember[];
  mentions: { article_id: string | number; member_id: string | number }[];
  factionsMap: Map<string, DprdFaction>;
  commissionsMap: Map<string, DprdCommission>;
  articleMetaMap: Map<string, NewsArticleRow>;
  loading: boolean;
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="y-glass flex flex-col gap-4 rounded-2xl border border-[var(--y-border)] p-5">
      <div>
        <h3 className="text-[15px] font-bold text-[var(--y-text)]">{title}</h3>
        <p className="mt-0.5 text-[12px] text-[var(--y-text-secondary)]">
          {subtitle}
        </p>
      </div>
      {children}
    </div>
  );
}

function getCssVar(name: string): string {
  if (typeof window === "undefined") return "#94a3b8";
  const val = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return val || "#94a3b8";
}

export function AnalyticsChartsTab({
  articles,
  members,
  mentions,
  factionsMap,
  commissionsMap,
  articleMetaMap,
  loading,
}: AnalyticsChartsTabProps) {
  const [granularity, setGranularity] = useState<"daily_30" | "monthly_all">(
    "daily_30",
  );

  const theme = useYudit((s) => {
    const anyState = s as unknown as { theme?: string };
    return anyState.theme ?? "dark";
  });

  const trendRef = useRef<HTMLCanvasElement>(null);
  const donutRef = useRef<HTMLCanvasElement>(null);
  const factionRef = useRef<HTMLCanvasElement>(null);
  const commissionRef = useRef<HTMLCanvasElement>(null);
  const chartsRef = useRef<Record<string, ChartType | null>>({});

  const activeArticles = useMemo(
    () => articles.filter((a) => a.curation_status !== "DISCARDED"),
    [articles],
  );

  const sentimentTotals = useMemo(() => {
    let pos = 0;
    let neu = 0;
    let neg = 0;
    activeArticles.forEach((a) => {
      const s = normalizeSentiment(a);
      if (s === "positive") pos++;
      else if (s === "negative") neg++;
      else neu++;
    });
    const total = Math.max(1, pos + neu + neg);
    return {
      pos,
      neu,
      neg,
      posPct: ((pos / total) * 100).toFixed(1),
      neuPct: ((neu / total) * 100).toFixed(1),
      negPct: ((neg / total) * 100).toFixed(1),
    };
  }, [activeArticles]);

  // 1. TREND CHART (WIB)
  useEffect(() => {
    if (loading || !trendRef.current) return;
    let cancelled = false;

    const run = async () => {
      const { Chart } = await import("chart.js/auto");
      if (cancelled || !trendRef.current) return;

      const buckets = new Map<string, SentimentBucket>();

      if (granularity === "daily_30") {
        let latestMs = 0;
        activeArticles.forEach((a) => {
          if (!a.published_at) return;
          const t = new Date(a.published_at).getTime();
          if (!Number.isNaN(t) && t > latestMs) latestMs = t;
        });
        const anchorMs = latestMs > 0 ? latestMs : Date.now();
        for (let i = 29; i >= 0; i--) {
          const key = getDateKeyWib(new Date(anchorMs - i * 86_400_000));
          if (key && !buckets.has(key)) {
            buckets.set(key, { positive: 0, neutral: 0, negative: 0 });
          }
        }
        activeArticles.forEach((a) => {
          const key = getDateKeyWib(a.published_at);
          if (key && buckets.has(key)) {
            buckets.get(key)![normalizeSentiment(a)] += 1;
          }
        });
      } else {
        activeArticles.forEach((a) => {
          const dayKey = getDateKeyWib(a.published_at);
          if (!dayKey) return;
          const monthKey = dayKey.slice(0, 7);
          if (!buckets.has(monthKey)) {
            buckets.set(monthKey, { positive: 0, neutral: 0, negative: 0 });
          }
          buckets.get(monthKey)![normalizeSentiment(a)] += 1;
        });
      }

      const keys = Array.from(buckets.keys()).sort();
      const labels = keys.map((k) =>
        granularity === "daily_30"
          ? k.split("-").slice(1).reverse().join("/")
          : k,
      );

      chartsRef.current.trend?.destroy();
      const textColor = getCssVar("--y-text-dim") || "#94a3b8";
      const gridColor = "rgba(148,163,184,0.1)";

      chartsRef.current.trend = new Chart(trendRef.current, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Netral",
              data: keys.map((k) => buckets.get(k)!.neutral),
              borderColor: "#3b82f6",
              backgroundColor: "rgba(59,130,246,0.16)",
              fill: true,
              tension: 0.35,
              pointRadius: 2,
            },
            {
              label: "Positif",
              data: keys.map((k) => buckets.get(k)!.positive),
              borderColor: "#10b981",
              backgroundColor: "rgba(16,185,129,0.16)",
              fill: true,
              tension: 0.35,
              pointRadius: 2,
            },
            {
              label: "Negatif",
              data: keys.map((k) => buckets.get(k)!.negative),
              borderColor: "#ef4444",
              backgroundColor: "rgba(239,68,68,0.16)",
              fill: true,
              tension: 0.35,
              pointRadius: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: {
              labels: {
                color: textColor,
                font: { family: "Inter", weight: 600 },
              },
            },
          },
          scales: {
            x: { ticks: { color: textColor }, grid: { color: gridColor } },
            y: {
              beginAtZero: true,
              ticks: { color: textColor, precision: 0 },
              grid: { color: gridColor },
            },
          },
        },
      });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [granularity, activeArticles, loading, theme]);

  // 2. SENTIMENT DONUT
  useEffect(() => {
    if (loading || !donutRef.current) return;
    let cancelled = false;

    const run = async () => {
      const { Chart } = await import("chart.js/auto");
      if (cancelled || !donutRef.current) return;

      chartsRef.current.donut?.destroy();
      const textColor = getCssVar("--y-text-dim") || "#94a3b8";

      chartsRef.current.donut = new Chart(donutRef.current, {
        type: "doughnut",
        data: {
          labels: ["Positif", "Netral", "Negatif"],
          datasets: [
            {
              data: [
                sentimentTotals.pos,
                sentimentTotals.neu,
                sentimentTotals.neg,
              ],
              backgroundColor: ["#10b981", "#3b82f6", "#ef4444"],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                color: textColor,
                font: { family: "Inter", weight: 600 },
              },
            },
          },
        },
      });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [sentimentTotals, loading, theme]);

  // 3. FACTION CHART
  useEffect(() => {
    if (loading || !factionRef.current) return;
    let cancelled = false;

    const run = async () => {
      const { Chart } = await import("chart.js/auto");
      if (cancelled || !factionRef.current) return;

      const memberById = new Map(
        members.map((m) => [String(m.id), m] as const),
      );
      const factionCounts = new Map<string, SentimentBucket>();
      const seen = new Set<string>();

      mentions.forEach((row) => {
        const pair = `${row.article_id}::${row.member_id}`;
        if (seen.has(pair)) return;
        seen.add(pair);
        const art = articleMetaMap.get(String(row.article_id));
        const mem = memberById.get(String(row.member_id));
        if (!art || !mem || art.curation_status === "DISCARDED" || mem.is_asn)
          return;
        const factionObj = factionsMap.get(String(mem.faction_id));
        const label =
          mem.fraksi ||
          factionObj?.short_name ||
          factionObj?.full_name ||
          "Lainnya";
        if (!factionCounts.has(label)) {
          factionCounts.set(label, { positive: 0, neutral: 0, negative: 0 });
        }
        factionCounts.get(label)![normalizeSentiment(art)] += 1;
      });

      const sortedLabels = Array.from(factionCounts.keys()).sort((a, b) => {
        const fa = factionCounts.get(a)!;
        const fb = factionCounts.get(b)!;
        return (
          fb.positive +
          fb.neutral +
          fb.negative -
          (fa.positive + fa.neutral + fa.negative)
        );
      });

      chartsRef.current.faction?.destroy();
      const textColor = getCssVar("--y-text-dim") || "#94a3b8";
      const gridColor = "rgba(148,163,184,0.1)";

      chartsRef.current.faction = new Chart(factionRef.current, {
        type: "bar",
        data: {
          labels: sortedLabels,
          datasets: [
            {
              label: "Positif",
              data: sortedLabels.map((l) => factionCounts.get(l)!.positive),
              backgroundColor: "#10b981",
            },
            {
              label: "Netral",
              data: sortedLabels.map((l) => factionCounts.get(l)!.neutral),
              backgroundColor: "#3b82f6",
            },
            {
              label: "Negatif",
              data: sortedLabels.map((l) => factionCounts.get(l)!.negative),
              backgroundColor: "#ef4444",
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: {
                color: textColor,
                font: { family: "Inter", weight: 600 },
              },
            },
          },
          scales: {
            x: {
              stacked: true,
              ticks: { color: textColor },
              grid: { color: gridColor },
            },
            y: {
              stacked: true,
              beginAtZero: true,
              ticks: { color: textColor, precision: 0 },
              grid: { color: gridColor },
            },
          },
        },
      });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [mentions, members, factionsMap, articleMetaMap, loading, theme]);

  // 4. COMMISSION CHART
  useEffect(() => {
    if (loading || !commissionRef.current) return;
    let cancelled = false;

    const run = async () => {
      const { Chart } = await import("chart.js/auto");
      if (cancelled || !commissionRef.current) return;

      const memberById = new Map(
        members.map((m) => [String(m.id), m] as const),
      );
      const groupCounts = new Map<string, number>([
        ["Pimpinan DPRD", 0],
        ["Komisi I", 0],
        ["Komisi II", 0],
        ["Komisi III", 0],
        ["Komisi IV", 0],
        ["Sekretariat (ASN)", 0],
      ]);
      const seen = new Set<string>();

      mentions.forEach((row) => {
        const pair = `${row.article_id}::${row.member_id}`;
        if (seen.has(pair)) return;
        seen.add(pair);
        const art = articleMetaMap.get(String(row.article_id));
        const mem = memberById.get(String(row.member_id));
        if (!art || !mem || art.curation_status === "DISCARDED") return;
        const commObj = commissionsMap.get(String(mem.commission_id));
        const raw = `${mem.komisi || ""} ${commObj?.name || ""} ${commObj?.code || ""} ${mem.jabatan || ""}`;

        let bucket = "Lainnya";
        if (mem.is_asn) bucket = "Sekretariat (ASN)";
        else if (
          mem.is_pimpinan ||
          /ketua dprd|wakil ketua dprd/i.test(raw)
        ) {
          bucket = "Pimpinan DPRD";
        } else if (matchesCommission(raw, "komisi iv")) bucket = "Komisi IV";
        else if (matchesCommission(raw, "komisi iii")) bucket = "Komisi III";
        else if (matchesCommission(raw, "komisi ii")) bucket = "Komisi II";
        else if (matchesCommission(raw, "komisi i")) bucket = "Komisi I";

        groupCounts.set(bucket, (groupCounts.get(bucket) || 0) + 1);
      });

      const labels = Array.from(groupCounts.keys());
      const values = labels.map((l) => groupCounts.get(l) || 0);

      chartsRef.current.commission?.destroy();
      const textColor = getCssVar("--y-text-dim") || "#94a3b8";
      const gridColor = "rgba(148,163,184,0.1)";

      chartsRef.current.commission = new Chart(commissionRef.current, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Total Penyebutan",
              data: values,
              backgroundColor: [
                "#f59e0b",
                "#3b82f6",
                "#06b6d4",
                "#8b5cf6",
                "#10b981",
                "#64748b",
                "#94a3b8",
              ],
              borderRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              beginAtZero: true,
              ticks: { color: textColor, precision: 0 },
              grid: { color: gridColor },
            },
            y: {
              ticks: {
                color: textColor,
                font: { family: "Inter", weight: 600 },
              },
              grid: { display: false },
            },
          },
        },
      });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [mentions, members, commissionsMap, articleMetaMap, loading, theme]);

  useEffect(() => {
    return () => {
      Object.values(chartsRef.current).forEach((c) => {
        try {
          c?.destroy();
        } catch {
          /* ignore */
        }
      });
      chartsRef.current = {};
    };
  }, []);

  if (loading && articles.length === 0) {
    return (
      <div className="y-glass grid min-h-[300px] place-items-center rounded-2xl border border-[var(--y-border)]">
        <span className="inline-flex items-center gap-2 text-[12px] text-[var(--y-text-mute)]">
          <Loader2 size={15} className="animate-spin" />
          Memuat analitik…
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="y-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--y-border)] p-4">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-[rgba(59,130,246,0.12)]">
            <TrendingUp size={17} className="text-[var(--y-primary)]" />
          </div>
          <div>
            <h2 className="text-[15px] font-bold text-[var(--y-text)]">
              Analitik Tren & Distribusi Sentimen
            </h2>
            <p className="text-[11px] text-[var(--y-text-secondary)]">
              Ringkasan volume pemberitaan aktif DPRD Kabupaten Kuningan (WIB)
            </p>
          </div>
        </div>
        <Select
          value={granularity}
          onValueChange={(v) =>
            setGranularity(v as "daily_30" | "monthly_all")
          }
        >
          <SelectTrigger className="h-9 w-[200px] border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[12px] text-[var(--y-text)]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="daily_30">30 Hari Terakhir</SelectItem>
            <SelectItem value="monthly_all">Seluruh Periode (Bulanan)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartCard
            title={
              granularity === "daily_30"
                ? "Tren Volume Pemberitaan (30 Hari Terakhir)"
                : "Tren Volume Pemberitaan (Bulanan)"
            }
            subtitle="Jumlah berita berdasarkan tanggal publikasi (WIB) dan sentimen"
          >
            <div className="relative h-[300px] w-full">
              <canvas ref={trendRef} />
            </div>
          </ChartCard>
        </div>
        <ChartCard
          title="Distribusi Sentimen"
          subtitle="Proporsi nada pemberitaan media"
        >
          <div className="relative h-[220px] w-full">
            <canvas ref={donutRef} />
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            <span className="rounded-full bg-[rgba(16,185,129,0.15)] px-2.5 py-0.5 text-[10px] font-semibold text-[#10b981]">
              Positif: {sentimentTotals.pos.toLocaleString("id-ID")} (
              {sentimentTotals.posPct}%)
            </span>
            <span className="rounded-full bg-[rgba(59,130,246,0.15)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--y-primary)]">
              Netral: {sentimentTotals.neu.toLocaleString("id-ID")} (
              {sentimentTotals.neuPct}%)
            </span>
            <span className="rounded-full bg-[rgba(239,68,68,0.15)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--y-danger)]">
              Negatif: {sentimentTotals.neg.toLocaleString("id-ID")} (
              {sentimentTotals.negPct}%)
            </span>
          </div>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Eksposur & Sentimen per Fraksi"
          subtitle="Akumulasi penyebutan anggota berdasarkan fraksi"
        >
          <div className="relative h-[300px] w-full">
            <canvas ref={factionRef} />
          </div>
        </ChartCard>
        <ChartCard
          title="Volume per Alat Kelengkapan / Komisi"
          subtitle="Perbandingan intensitas liputan Pimpinan, Komisi I–IV, dan Sekretariat"
        >
          <div className="relative h-[300px] w-full">
            <canvas ref={commissionRef} />
          </div>
        </ChartCard>
      </div>
    </div>
  );
}