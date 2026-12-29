// src/components/yudit/views/news-view.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UploadErrorBoundary } from "@/components/UploadErrorBoundary";
import { AnalyticsChartsTab } from "@/components/yudit/news/analytics-charts-tab";
import { ArticlesArchiveTab } from "@/components/yudit/news/articles-archive-tab";
import { IngestionHistoryTab } from "@/components/yudit/news/ingestion-history-tab";
import { ManualArticlesTab } from "@/components/yudit/news/manual-articles-tab";
import { MembersRankingTab } from "@/components/yudit/news/members-ranking-tab";
import {
  NewsStatusCard,
  type NewsKpi,
} from "@/components/yudit/news/news-status-card";
import {
  getNewsSession,
  getScrapeStatus,
  listAllArticlesMeta,
  listArticleMentions,
  listDprdMembers,
  loadReferenceTables,
} from "@/lib/news/api";
import { isNewsConfigured } from "@/lib/news/supabase";
import {
  isManualCurationStatus,
  type ArticleMemberRow,
  type DprdCommission,
  type DprdFaction,
  type DprdMember,
  type MediaSource,
  type MemberFilter,
  type MemberStat,
  type NewsArticleRow,
  type NewsSession,
  type ScrapeStatus,
} from "@/lib/news/types";
import { normalizeSentiment } from "@/lib/news/validation";

type ConnectionStatus = "loading" | "online" | "error";

export interface NewsViewProps {
  canWrite?: boolean;
}

export function NewsView({ canWrite }: NewsViewProps = {}) {
  const [status, setStatus] = useState<ScrapeStatus | null>(null);
  const [newsSession, setNewsSession] = useState<NewsSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState("archive");
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [memberStatusFilter, setMemberStatusFilter] =
    useState<MemberFilter["status"]>("ACTIVE");

  const [members, setMembers] = useState<DprdMember[]>([]);
  const [mentions, setMentions] = useState<ArticleMemberRow[]>([]);
  const [allArticles, setAllArticles] = useState<NewsArticleRow[]>([]);
  const [sourcesMap, setSourcesMap] = useState<Map<string, MediaSource>>(() => new Map());
  const [factionsMap, setFactionsMap] = useState<Map<string, DprdFaction>>(() => new Map());
  const [commissionsMap, setCommissionsMap] = useState<Map<string, DprdCommission>>(() => new Map());

  useEffect(() => {
    let active = true;
    void getNewsSession().then((session) => {
      if (active) setNewsSession(session);
    });
    return () => { active = false; };
  }, []);

  const effectiveCanWrite =
    canWrite !== undefined ? Boolean(canWrite) : Boolean(newsSession?.isAdmin);

  const articleMetaMap = useMemo(() => {
    const m = new Map<string, NewsArticleRow>();
    allArticles.forEach((a) => m.set(String(a.id), a));
    return m;
  }, [allArticles]);

  const articleMemberMap = useMemo(() => {
    const m = new Map<string, { member: DprdMember }[]>();
    const memberById = new Map(members.map((x) => [String(x.id), x] as const));
    mentions.forEach((row) => {
      const artId = String(row.article_id);
      if (!articleMetaMap.has(artId)) return;
      const memId = String(row.member_id);
      const mem = memberById.get(memId);
      if (!mem) return;
      if (!m.has(artId)) m.set(artId, []);
      const arr = m.get(artId)!;
      if (!arr.some((x) => String(x.member.id) === memId)) arr.push({ member: mem });
    });
    return m;
  }, [mentions, members, articleMetaMap]);

  const memberCountsMap = useMemo(() => {
    const counts = new Map<string, number>();
    const seen = new Set<string>();
    mentions.forEach((row) => {
      const artId = String(row.article_id);
      const memId = String(row.member_id);
      const pair = `${artId}::${memId}`;
      if (seen.has(pair)) return;
      seen.add(pair);
      const art = articleMetaMap.get(artId);
      if (!art || art.curation_status === "DISCARDED") return;
      counts.set(memId, (counts.get(memId) ?? 0) + 1);
    });
    return counts;
  }, [mentions, articleMetaMap]);

  const memberStatsMap = useMemo(() => {
    const m = new Map<string, MemberStat>();
    const seen = new Set<string>();
    mentions.forEach((row) => {
      const artId = String(row.article_id);
      const memId = String(row.member_id);
      const pair = `${artId}::${memId}`;
      if (seen.has(pair)) return;
      seen.add(pair);
      const art = articleMetaMap.get(artId);
      if (!art || art.curation_status === "DISCARDED") return;
      if (
        memberStatusFilter === "PUBLISHED" &&
        art.curation_status !== "AUTO_PUBLISHED" &&
        art.curation_status !== "MANUAL_PUBLISHED"
      ) return;
      const score = Number(art.relevance_score || 0);
      const pubTime = art.published_at ? new Date(art.published_at).getTime() : 0;
      if (!m.has(memId)) {
        m.set(memId, { count: 0, topTitle: art.title || "—", bestScore: -1, bestTime: -1 });
      }
      const stat = m.get(memId)!;
      stat.count += 1;
      if (score > stat.bestScore || (score === stat.bestScore && pubTime > stat.bestTime)) {
        stat.bestScore = score;
        stat.bestTime = pubTime;
        stat.topTitle = art.title || "—";
      }
    });
    return m;
  }, [mentions, articleMetaMap, memberStatusFilter]);

  const effectiveStatus = useMemo<ScrapeStatus | null>(() => {
    if (!status) return null;

    let maxIngestMs = 0;
    let maxIngestIso: string | null = null;
    let manualTotal = 0;
    let manualPub = 0;

    allArticles.forEach((a) => {
      if (isManualCurationStatus(a.curation_status)) {
        manualTotal += 1;
        if (a.curation_status === "MANUAL_PUBLISHED") manualPub += 1;
        return;
      }
      const ts = a.scraped_at || a.created_at || a.published_at;
      if (!ts) return;
      const ms = new Date(ts).getTime();
      if (!Number.isNaN(ms) && ms > maxIngestMs) { maxIngestMs = ms; maxIngestIso = ts; }
    });

    const lastArticleAt = maxIngestIso ?? status.lastArticleAt;
    const lastRunRaw = status.lastRun?.finished_at ?? status.lastRun?.started_at ?? null;
    const lastRunMs = lastRunRaw ? new Date(lastRunRaw).getTime() : 0;
    const lastArtMs = lastArticleAt ? new Date(lastArticleAt).getTime() : 0;

    return {
      ...status,
      lastArticleAt,
      isRunLogStale: lastArtMs > 0 && (!lastRunMs || lastArtMs - lastRunMs > 60 * 60 * 1000),
      manualCount: allArticles.length > 0 ? manualTotal : status.manualCount,
      manualPublishedCount: allArticles.length > 0 ? manualPub : status.manualPublishedCount,
      scrapedCount: allArticles.length > 0 ? Math.max(0, allArticles.length - manualTotal) : status.scrapedCount,
    };
  }, [status, allArticles]);

  const kpi = useMemo<NewsKpi>(() => {
    let active = 0, published = 0, manual = 0, manualPublished = 0, pendingReview = 0, discarded = 0;
    let pos = 0, neu = 0, neg = 0;

    allArticles.forEach((a) => {
      if (isManualCurationStatus(a.curation_status)) {
        manual += 1;
        if (a.curation_status === "MANUAL_PUBLISHED") manualPublished += 1;
      }
      if (a.curation_status !== "DISCARDED") {
        active += 1;
        const s = normalizeSentiment(a);
        if (s === "positive") pos++;
        else if (s === "negative") neg++;
        else neu++;
      }
      if (a.curation_status === "AUTO_PUBLISHED" || a.curation_status === "MANUAL_PUBLISHED") published += 1;
      if (a.curation_status === "PENDING_REVIEW") pendingReview += 1;
      if (a.curation_status === "DISCARDED") discarded += 1;
    });

    const totalSent = Math.max(1, pos + neu + neg);
    const maxSent = Math.max(pos, neu, neg);
    const domLabel = maxSent === pos ? "Positif" : maxSent === neg ? "Negatif" : "Netral";
    const domPct = ((maxSent / totalSent) * 100).toFixed(0);
    const asnCount = members.filter((m) => m.is_asn === true).length;
    const dprdCount = members.length - asnCount;

    return {
      activeArticles: active, publishedCount: published, manualCount: manual,
      manualPublishedCount: manualPublished, totalArchive: allArticles.length,
      pendingReviewCount: pendingReview, discardedCount: discarded,
      totalMembers: members.length, dprdCount, asnCount,
      dominantLabel: domLabel, dominantPct: domPct,
      posCount: pos, neuCount: neu, negCount: neg,
    };
  }, [allArticles, members]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!isNewsConfigured()) {
        throw new Error(
          "Server belum dikonfigurasi. Hubungi administrator untuk mengatur SUPABASE_NEWS_URL / SUPABASE_NEWS_ANON_KEY di Vercel Environment Variables (server-only).",
        );
      }

      const [statusRes, refTables, membersRes, mentionsRes, articlesRes] = await Promise.all([
        getScrapeStatus(),
        loadReferenceTables(),
        listDprdMembers(),
        listArticleMentions(),
        listAllArticlesMeta(),
      ]);

      setStatus(statusRes);
      setSourcesMap(refTables.sourcesMap);
      setFactionsMap(refTables.factionsMap);
      setCommissionsMap(refTables.commissionsMap);
      setMembers(membersRes);
      setMentions(mentionsRes);
      setAllArticles(articlesRes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Status Berita gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const connStatus: ConnectionStatus = loading ? "loading" : error ? "error" : "online";
  const handleFilterByMember = useCallback((memberId: string) => {
    setSelectedMemberId(memberId);
    setActiveTab("archive");
  }, []);
  const kpiForCard = loading && allArticles.length === 0 ? undefined : kpi;

  return (
    <div className="y-anim-fade">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--y-text)]">Media Monitoring DPRD Kuningan</h1>
          <p className="text-[13px] text-[var(--y-text-dim)]">
            Pemantauan pemberitaan, kelola artikel manual, &amp; eksposur legislatif Kabupaten Kuningan
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
            connStatus === "loading"
              ? "bg-[rgba(245,158,11,0.15)] text-[#f59e0b]"
              : connStatus === "error"
                ? "bg-[rgba(239,68,68,0.15)] text-[var(--y-danger)]"
                : "bg-[rgba(16,185,129,0.15)] text-[#10b981]"
          }`}>
            {connStatus === "loading" && "⏳ Memuat data..."}
            {connStatus === "online" && "● Live Terhubung"}
            {connStatus === "error" && "✕ Gagal Memuat"}
          </span>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 text-[13px] font-semibold text-[var(--y-text-dim)] transition-all hover:border-[var(--y-primary)] hover:text-[var(--y-text)] disabled:opacity-60"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Muat Ulang
          </button>
        </div>
      </div>

      <NewsStatusCard
        status={effectiveStatus}
        loading={loading}
        error={error}
        onRetry={loadAll}
        kpi={kpiForCard}
        sourcesCount={sourcesMap.size}
        totalArticles={allArticles.length}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-5 gap-4">
        <TabsList className="flex w-full flex-wrap justify-start gap-1 bg-[var(--y-bg-elev)] p-1">
          <TabsTrigger value="archive" className="text-[var(--y-text-dim)] data-[state=active]:bg-[var(--y-bg-elev-2)] data-[state=active]:text-[var(--y-text)]">📰 Arsip Berita</TabsTrigger>
          <TabsTrigger value="manual" className="text-[var(--y-text-dim)] data-[state=active]:bg-[var(--y-bg-elev-2)] data-[state=active]:text-[var(--y-text)]">
            ✍️ Kelola Manual{kpi.manualCount ? ` (${kpi.manualCount})` : ""}
          </TabsTrigger>
          <TabsTrigger value="members" className="text-[var(--y-text-dim)] data-[state=active]:bg-[var(--y-bg-elev-2)] data-[state=active]:text-[var(--y-text)]">🏆 Peringkat Anggota</TabsTrigger>
          <TabsTrigger value="analytics" className="text-[var(--y-text-dim)] data-[state=active]:bg-[var(--y-bg-elev-2)] data-[state=active]:text-[var(--y-text)]">📈 Grafik &amp; Sentimen</TabsTrigger>
          <TabsTrigger value="runs" className="text-[var(--y-text-dim)] data-[state=active]:bg-[var(--y-bg-elev-2)] data-[state=active]:text-[var(--y-text)]">📅 Riwayat Eksekusi</TabsTrigger>
        </TabsList>

        <TabsContent value="archive">
          <UploadErrorBoundary>
            <ArticlesArchiveTab
              articles={allArticles} members={members} memberCountsMap={memberCountsMap}
              sourcesMap={sourcesMap} articleMemberMap={articleMemberMap}
              selectedMemberId={selectedMemberId} onSelectMemberId={setSelectedMemberId}
              loading={loading} error={error} onRetry={loadAll}
            />
          </UploadErrorBoundary>
        </TabsContent>

        <TabsContent value="manual">
          <UploadErrorBoundary>
            <ManualArticlesTab
              articles={allArticles} members={members} sourcesMap={sourcesMap}
              articleMemberMap={articleMemberMap} canWrite={effectiveCanWrite}
              loading={loading} onChanged={loadAll}
            />
          </UploadErrorBoundary>
        </TabsContent>

        <TabsContent value="members">
          <UploadErrorBoundary>
            <MembersRankingTab
              members={members} factionsMap={factionsMap} commissionsMap={commissionsMap}
              memberStatsMap={memberStatsMap} statusFilter={memberStatusFilter}
              onStatusFilterChange={setMemberStatusFilter} onFilterArticlesByMember={handleFilterByMember}
            />
          </UploadErrorBoundary>
        </TabsContent>

        <TabsContent value="analytics">
          <UploadErrorBoundary>
            <AnalyticsChartsTab
              articles={allArticles} members={members} mentions={mentions}
              factionsMap={factionsMap} commissionsMap={commissionsMap}
              articleMetaMap={articleMetaMap} loading={loading}
            />
          </UploadErrorBoundary>
        </TabsContent>

        <TabsContent value="runs">
          <UploadErrorBoundary>
            <IngestionHistoryTab articles={allArticles} />
          </UploadErrorBoundary>
        </TabsContent>
      </Tabs>
    </div>
  );
}