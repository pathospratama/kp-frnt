// src/lib/news/api.ts
import { getNextScrapeRun } from "@/lib/news/schedule";
import {
  getNewsSupabase,
  getNewsThumbnailBucket,
  getNewsUrl,
  isNewsConfigured,
} from "@/lib/news/supabase";
import {
  isManualCurationStatus,
  type ArticleMemberRow,
  type DprdCategory,
  type DprdCommission,
  type DprdFaction,
  type DprdMember,
  type ManualArticle,
  type ManualArticleWritePayload,
  type MediaSource,
  type NewsArticleRow,
  type NewsListParams,
  type NewsSession,
  type Paginated,
  type ScrapeRun,
  type ScrapeRunStatus,
  type ScrapeStatus,
  type ScrapedArticle,
} from "@/lib/news/types";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const SCRAPED_OR_FILTER =
  "curation_status.is.null,curation_status.not.like.MANUAL_%";

const MIN_TITLE_LENGTH = 3;
const MIN_CONTENT_LENGTH = 10;
const MAX_EXCERPT_LENGTH = 1000;
const MAX_AUTHOR_LENGTH = 200;
const MAX_URL_LENGTH = 2000;

const REDACTED_URL_PATTERN = /%5Bredacted%5D|\[redacted\]/i;

export class NewsApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "NewsApiError";
  }
}

export function parseNewsError(status: number, body: unknown): NewsApiError {
  const record =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const nested =
    record.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : {};

  let detailMessage: string | null = null;

  if (typeof record.detail === "string" && record.detail.trim()) {
    detailMessage = record.detail.trim();
  }

  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const messages: string[] = [];
    for (const item of record.detail) {
      if (typeof item === "string") {
        messages.push(item.trim());
        continue;
      }
      if (item && typeof item === "object") {
        const err = item as Record<string, unknown>;
        const msg = typeof err.msg === "string" ? err.msg.trim() : "";
        const loc = Array.isArray(err.loc)
          ? err.loc
              .filter((x) => x !== "body")
              .map((x) => String(x))
              .join(".")
          : "";
        if (msg) messages.push(loc ? `${loc}: ${msg}` : msg);
      }
    }
    if (messages.length > 0) detailMessage = messages.join("; ");
  }

  const code =
    typeof nested.code === "string"
      ? nested.code
      : typeof record.code === "string"
        ? record.code
        : `http_${status}`;

  const message =
    detailMessage ??
    (typeof nested.message === "string"
      ? nested.message
      : typeof record.message === "string"
        ? record.message
        : `Permintaan Berita gagal (HTTP ${status}).`);

  return new NewsApiError(status, code, message);
}

export function isUsableImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = String(url).trim();
  if (!trimmed) return false;
  if (REDACTED_URL_PATTERN.test(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed);
}

export function buildNewsImageUrl(
  path: string | null | undefined,
): string | null {
  const raw = String(path ?? "").trim();
  if (!raw) return null;
  if (REDACTED_URL_PATTERN.test(raw)) return null;

  if (/^https?:\/\//i.test(raw)) return raw;

  const segments = raw.split("/");
  if (
    raw.includes("\\") ||
    raw.startsWith("/") ||
    segments.some((segment) => !segment || segment === "." || segment === "..")
  ) {
    return null;
  }

  const base = getNewsUrl();
  if (!base) return null;

  const bucket = getNewsThumbnailBucket();
  const encoded = segments.map((s) => encodeURIComponent(s)).join("/");
  return `${base}/${bucket}/${encoded}`;
}

export function resolveArticleThumbnail(
  row?: Partial<NewsArticleRow> | null,
): string | null {
  if (!row) return null;
  const candidates = [
    row.thumbnail_url,
    row.image_url,
    row.og_image,
    row.lead_image_url,
    row.cover_image,
    row.media_url,
  ];
  for (const c of candidates) {
    const resolved = buildNewsImageUrl(c);
    if (resolved) return resolved;
  }
  return null;
}

function emptyPage<T>(page: number, pageSize: number): Paginated<T> {
  return { items: [], total: 0, page, pageSize };
}

function pageParams(params: NewsListParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, params.pageSize ?? 10);
  const from = (page - 1) * pageSize;
  return { page, pageSize, from, to: from + pageSize - 1 };
}

function normalizeRunStatus(value: unknown): ScrapeRunStatus {
  const raw = String(value ?? "").toLowerCase().trim();
  if (raw === "success" || raw === "succeeded" || raw === "ok") return "success";
  if (raw === "partial" || raw === "warning") return "partial";
  if (raw === "running" || raw === "pending" || raw === "in_progress") return "running";
  return "failed";
}

function sanitizePostgrestSearch(input?: string): string {
  if (!input) return "";
  return input.replace(/[%,()*\\"']/g, " ").replace(/\s+/g, " ").trim();
}

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = String(err.code ?? "").toUpperCase();
  const msg = String(err.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

function requireConfiguredClient() {
  if (!isNewsConfigured()) {
    throw new NewsApiError(
      500,
      "not_configured",
      "Server belum dikonfigurasi. Hubungi administrator untuk mengatur SUPABASE_NEWS_URL / SUPABASE_NEWS_ANON_KEY di Vercel Environment Variables (server-only).",
    );
  }
  const client = getNewsSupabase();
  if (!client) {
    throw new NewsApiError(
      500,
      "not_configured",
      "Client Supabase Berita gagal diinisialisasi.",
    );
  }
  return client;
}

/**
 * Helper: normalisasi `data` dari query Supabase agar selalu berupa array.
 * Query `select()` bisa return `T[]`, `T` (maybeSingle), atau `null`.
 */
function toArray<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data == null) return [];
  return [data as T];
}

function extractJoinedSourceName(row: Record<string, unknown>): string | null {
  const joined = row.media_sources;
  if (Array.isArray(joined) && joined.length > 0) {
    const first = joined[0] as Record<string, unknown> | null;
    if (first && typeof first.name === "string") return first.name;
  } else if (joined && typeof joined === "object") {
    const name = (joined as Record<string, unknown>).name;
    if (typeof name === "string") return name;
  }
  if (typeof row.source_name === "string") return row.source_name;
  return null;
}

function mapUnifiedRowToManual(row: Record<string, unknown>): ManualArticle {
  const thumb = resolveArticleThumbnail(row as NewsArticleRow);
  const keywords = Array.isArray(row.matched_keywords)
    ? (row.matched_keywords as unknown[]).map((k) => String(k))
    : [];
  const rawUrl =
    typeof row.canonical_url === "string" && row.canonical_url
      ? row.canonical_url
      : null;

  return {
    id: String(row.id ?? ""),
    slug: String(row.url_hash ?? row.id ?? ""),
    title: String(row.title ?? ""),
    summary:
      typeof row.excerpt === "string"
        ? row.excerpt
        : typeof row.summary === "string"
          ? row.summary
          : null,
    content: String(row.content_clean ?? row.content ?? ""),
    source_name: extractJoinedSourceName(row),
    source_url: rawUrl,
    published_at: String(row.published_at ?? row.created_at ?? ""),
    categories: keywords,
    image_path: typeof row.thumbnail_url === "string" ? row.thumbnail_url : null,
    image_url: thumb,
    curation_status:
      typeof row.curation_status === "string" ? row.curation_status : null,
    created_by: typeof row.author === "string" ? row.author : null,
    created_at: String(row.created_at ?? row.published_at ?? ""),
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

function mapUnifiedRowToScraped(row: Record<string, unknown>): ScrapedArticle {
  return {
    id: String(row.id ?? ""),
    url: String(row.canonical_url ?? row.url ?? ""),
    title: String(row.title ?? ""),
    published_at: typeof row.published_at === "string" ? row.published_at : null,
    summary:
      typeof row.excerpt === "string"
        ? row.excerpt
        : typeof row.summary === "string"
          ? row.summary
          : null,
    source: extractJoinedSourceName(row),
    image: resolveArticleThumbnail(row as NewsArticleRow),
    payload: row,
    scraped_at:
      typeof row.scraped_at === "string"
        ? row.scraped_at
        : typeof row.created_at === "string"
          ? row.created_at
          : null,
  };
}

// =====================================================
// AUTH
// =====================================================

export async function getNewsSession(): Promise<NewsSession | null> {
  try {
    const sessionRes = await fetch("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
    });
    if (!sessionRes.ok) return null;

    const sessionData = (await sessionRes.json()) as {
      authenticated?: boolean;
      user?: { id?: string; email?: string; role?: string };
    };

    if (!sessionData?.authenticated || !sessionData.user?.id) return null;

    const role = String(sessionData.user.role ?? "").toLowerCase();
    const isRoleAdmin = role === "owner" || role === "super_admin";

    if (!isRoleAdmin) {
      return {
        id: sessionData.user.id,
        email: sessionData.user.email ?? null,
        isAdmin: false,
      };
    }

    try {
      const healthRes = await fetch("/api/proxy/news/health", {
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      return {
        id: sessionData.user.id,
        email: sessionData.user.email ?? null,
        isAdmin: healthRes.ok,
      };
    } catch {
      return {
        id: sessionData.user.id,
        email: sessionData.user.email ?? null,
        isAdmin: false,
      };
    }
  } catch {
    return null;
  }
}

// =====================================================
// ARTICLES LISTERS
// =====================================================

export async function listUnifiedManualArticles(
  params: NewsListParams = {},
): Promise<Paginated<NewsArticleRow>> {
  const { page, pageSize, from, to } = pageParams(params);
  const client = getNewsSupabase();
  if (!client) return emptyPage<NewsArticleRow>(page, pageSize);

  let query = client
    .from<NewsArticleRow>("articles")
    .select("*", { count: "exact" })
    .order("published_at", { ascending: false })
    .range(from, to);

  if (params.status && params.status !== "ALL") {
    query = query.eq("curation_status", params.status);
  } else {
    query = query.like("curation_status", "MANUAL_%");
  }

  const safe = sanitizePostgrestSearch(params.search);
  if (safe) {
    query = query.or(
      `title.ilike.%${safe}%,excerpt.ilike.%${safe}%,content_clean.ilike.%${safe}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw new NewsApiError(500, "query_failed", error.message);

  return {
    items: toArray<NewsArticleRow>(data),
    total: count ?? 0,
    page,
    pageSize,
  };
}

export async function listManualArticles(
  params: NewsListParams = {},
): Promise<Paginated<ManualArticle>> {
  const { page, pageSize, from, to } = pageParams(params);
  const client = getNewsSupabase();
  if (!client) return emptyPage<ManualArticle>(page, pageSize);

  const safe = sanitizePostgrestSearch(params.search);
  const runQuery = (withJoin: boolean) => {
    const selectClause = withJoin ? "*, media_sources(id, name, domain)" : "*";
    let query = client
      .from<Record<string, unknown>>("articles")
      .select(selectClause, { count: "exact" })
      .order("published_at", { ascending: false })
      .range(from, to);
    if (params.status && params.status !== "ALL") {
      query = query.eq("curation_status", params.status);
    } else {
      query = query.like("curation_status", "MANUAL_%");
    }
    if (safe) query = query.or(`title.ilike.%${safe}%,excerpt.ilike.%${safe}%`);
    return query;
  };

  let res = await runQuery(true);
  if (res.error) res = await runQuery(false);
  if (res.error) throw new NewsApiError(500, "query_failed", res.error.message);

  return {
    items: toArray<Record<string, unknown>>(res.data).map(mapUnifiedRowToManual),
    total: res.count ?? 0,
    page,
    pageSize,
  };
}

export async function listScrapedArticles(
  params: NewsListParams = {},
): Promise<Paginated<ScrapedArticle>> {
  const { page, pageSize, from, to } = pageParams(params);
  const client = getNewsSupabase();
  if (!client) return emptyPage<ScrapedArticle>(page, pageSize);

  const safe = sanitizePostgrestSearch(params.search);
  const runQuery = (withJoin: boolean) => {
    const selectClause = withJoin ? "*, media_sources(id, name, domain)" : "*";
    let query = client
      .from<Record<string, unknown>>("articles")
      .select(selectClause, { count: "exact" })
      .or(SCRAPED_OR_FILTER)
      .order("published_at", { ascending: false })
      .range(from, to);
    if (safe) query = query.or(`title.ilike.%${safe}%,excerpt.ilike.%${safe}%`);
    if (params.source?.trim()) query = query.eq("source_id", params.source.trim());
    return query;
  };

  let res = await runQuery(true);
  if (res.error) res = await runQuery(false);
  if (res.error) throw new NewsApiError(500, "query_failed", res.error.message);

  return {
    items: toArray<Record<string, unknown>>(res.data).map(mapUnifiedRowToScraped),
    total: res.count ?? 0,
    page,
    pageSize,
  };
}

// =====================================================
// SCRAPE STATUS
// =====================================================

export async function getScrapeStatus(): Promise<ScrapeStatus> {
  const nextRunAt = getNextScrapeRun().toISOString();
  const client = getNewsSupabase();
  if (!client) {
    return {
      lastRun: null,
      lastArticleAt: null,
      isRunLogStale: false,
      manualCount: 0,
      manualPublishedCount: 0,
      scrapedCount: 0,
      nextRunAt,
      runError: "Konfigurasi Supabase Berita belum diset.",
    };
  }

  const [
    runSettled,
    totalCountSettled,
    manualCountSettled,
    manualPubSettled,
    latestScrapedSettled,
  ] = await Promise.allSettled([
    client
      .from<Record<string, unknown>>("scrape_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client.from("articles").select("*", { count: "exact", head: true }),
    client
      .from("articles")
      .select("*", { count: "exact", head: true })
      .like("curation_status", "MANUAL_%"),
    client
      .from("articles")
      .select("*", { count: "exact", head: true })
      .eq("curation_status", "MANUAL_PUBLISHED"),
    client
      .from<Record<string, unknown>>("articles")
      .select("*")
      .or(SCRAPED_OR_FILTER)
      .order("published_at", { ascending: false })
      .limit(10),
  ]);

  let lastRun: ScrapeRun | null = null;
  let runError: string | null = null;

  if (runSettled.status === "fulfilled") {
    if (runSettled.value.error) {
      runError = runSettled.value.error.message;
    } else if (runSettled.value.data) {
      const raw = runSettled.value.data as Record<string, unknown>;
      const articlesSaved =
        raw.articles_saved !== undefined && raw.articles_saved !== null
          ? Number(raw.articles_saved)
          : null;
      lastRun = {
        id: String(raw.id ?? raw.run_id ?? ""),
        run_id: raw.run_id ? String(raw.run_id) : null,
        started_at: String(raw.started_at ?? ""),
        finished_at: raw.finished_at ? String(raw.finished_at) : null,
        status: normalizeRunStatus(raw.status),
        found: Number(raw.found ?? raw.articles_found ?? articlesSaved ?? 0),
        inserted: Number(raw.inserted ?? raw.articles_inserted ?? articlesSaved ?? 0),
        updated: Number(raw.updated ?? raw.articles_updated ?? 0),
        articles_saved: articlesSaved,
        duration_seconds:
          raw.duration_seconds != null
            ? Number(raw.duration_seconds)
            : raw.duration_sec != null
              ? Number(raw.duration_sec)
              : null,
        sources_total: raw.sources_total != null ? Number(raw.sources_total) : null,
        sources_ok: raw.sources_ok != null ? Number(raw.sources_ok) : null,
        sources_failed: raw.sources_failed != null ? Number(raw.sources_failed) : null,
        error:
          typeof raw.error === "string"
            ? raw.error
            : typeof raw.error_message === "string"
              ? raw.error_message
              : null,
        error_message:
          typeof raw.error_message === "string" ? raw.error_message : null,
      };
    }
  } else {
    runError =
      runSettled.reason instanceof Error
        ? runSettled.reason.message
        : "Gagal membaca tabel scrape_runs.";
  }

  const totalArticlesCount =
    totalCountSettled.status === "fulfilled" && !totalCountSettled.value.error
      ? (totalCountSettled.value.count ?? 0)
      : 0;

  const manualCount =
    manualCountSettled.status === "fulfilled" && !manualCountSettled.value.error
      ? (manualCountSettled.value.count ?? 0)
      : 0;

  const manualPublishedCount =
    manualPubSettled.status === "fulfilled" && !manualPubSettled.value.error
      ? (manualPubSettled.value.count ?? 0)
      : 0;

  let lastArticleAt: string | null = null;
  let lastArticleMs = 0;

  if (
    latestScrapedSettled.status === "fulfilled" &&
    !latestScrapedSettled.value.error
  ) {
    const rows = toArray<Record<string, unknown>>(latestScrapedSettled.value.data);
    for (const row of rows) {
      if (isManualCurationStatus(String(row.curation_status ?? ""))) continue;
      const ts = row.scraped_at ?? row.created_at ?? row.published_at;
      if (typeof ts !== "string" || !ts) continue;
      const ms = new Date(ts).getTime();
      if (!Number.isNaN(ms) && ms > lastArticleMs) {
        lastArticleMs = ms;
        lastArticleAt = ts;
      }
    }
  }

  const lastRunRaw = lastRun?.finished_at ?? lastRun?.started_at ?? null;
  const lastRunMs = lastRunRaw ? new Date(lastRunRaw).getTime() : 0;
  const isRunLogStale =
    lastArticleMs > 0 &&
    (!lastRunMs || lastArticleMs - lastRunMs > 60 * 60 * 1000);

  return {
    lastRun,
    lastArticleAt,
    isRunLogStale,
    manualCount,
    manualPublishedCount,
    scrapedCount: Math.max(0, totalArticlesCount - manualCount),
    nextRunAt,
    runError,
  };
}

// =====================================================
// ADMIN WRITE — lewat BFF proxy (FastAPI)
// =====================================================

async function adminFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(`/api/proxy${path}`, {
    ...init,
    credentials: "include",
    signal: AbortSignal.timeout(30_000),
  });

  if (res.status === 204) return undefined as T;

  const rawText = await res.text();
  let body: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      body = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      body = null;
    }
  }

  if (!res.ok) {
    if (process.env.NODE_ENV !== "production") {
      console.error(
        `[adminFetch] ${res.status} ${path}`,
        "payload:", init.body,
        "response:", body ?? rawText,
      );
    }
    throw parseNewsError(res.status, body ?? { message: rawText });
  }

  return (body?.data ?? body) as T;
}

function toPositiveInt(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;
  const num = Number(str);
  if (!Number.isFinite(num) || !Number.isInteger(num)) return null;
  if (num < 1) return null;
  return num;
}

function truncateOrNull(value: unknown, maxLen: number): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function toBackendCreatePayload(payload: ManualArticleWritePayload): Record<string, unknown> {
  const backend: Record<string, unknown> = {
    title: payload.title,
    content: payload.content_clean,
    curation_status: mapCurationStatus(payload.curation_status),
  };

  if (payload.excerpt) {
    const ex = truncateOrNull(payload.excerpt, MAX_EXCERPT_LENGTH);
    if (ex) backend.excerpt = ex;
  }
  if (payload.author) {
    const au = truncateOrNull(payload.author, MAX_AUTHOR_LENGTH);
    if (au) backend.author = au;
  }
  if (payload.published_at) {
    try {
      const d = new Date(payload.published_at);
      if (!Number.isNaN(d.getTime())) backend.published_at = d.toISOString();
    } catch { /* ignore */ }
  }
  if (payload.thumbnail_url) {
    const normalized = buildNewsImageUrl(payload.thumbnail_url);
    if (normalized) {
      const tu = truncateOrNull(normalized, MAX_URL_LENGTH);
      if (tu) backend.thumbnail_url = tu;
    }
  }
  if (payload.canonical_url) {
    const cu = truncateOrNull(payload.canonical_url, MAX_URL_LENGTH);
    if (cu) backend.canonical_url = cu;
  }
  const categoryIds = payload.category_ids ?? [];
  if (categoryIds.length > 0) {
    const valid = categoryIds.map(toPositiveInt).filter((id): id is number => id !== null);
    if (valid.length > 0) {
      backend.categories = valid.map((id, idx) => ({ category_id: id, is_primary: idx === 0 }));
    }
  }
  const memberIds = payload.member_ids ?? [];
  if (memberIds.length > 0) {
    const valid = memberIds.map(toPositiveInt).filter((id): id is number => id !== null);
    if (valid.length > 0) {
      backend.members = valid.map((id) => ({ member_id: id, match_method: "manual" }));
    }
  }
  return backend;
}

function toBackendUpdatePayload(payload: Partial<ManualArticleWritePayload>): Record<string, unknown> {
  const backend: Record<string, unknown> = {};
  if (payload.title !== undefined) backend.title = payload.title;
  if (payload.content_clean !== undefined) backend.content = payload.content_clean;
  if (payload.excerpt !== undefined) {
    const ex = truncateOrNull(payload.excerpt, MAX_EXCERPT_LENGTH);
    backend.excerpt = ex ?? null;
  }
  if (payload.author !== undefined) {
    backend.author = truncateOrNull(payload.author, MAX_AUTHOR_LENGTH);
  }
  if (payload.published_at !== undefined && payload.published_at) {
    try {
      const d = new Date(payload.published_at);
      if (!Number.isNaN(d.getTime())) backend.published_at = d.toISOString();
    } catch { /* ignore */ }
  }
  if (payload.thumbnail_url !== undefined) {
    if (payload.thumbnail_url === null || payload.thumbnail_url === "") {
      backend.thumbnail_url = null;
    } else {
      const normalized = buildNewsImageUrl(payload.thumbnail_url);
      if (normalized) {
        const tu = truncateOrNull(normalized, MAX_URL_LENGTH);
        if (tu) backend.thumbnail_url = tu;
      }
    }
  }
  if (payload.curation_status !== undefined) {
    backend.curation_status = mapCurationStatus(payload.curation_status);
  }
  if (payload.category_ids !== undefined) {
    const valid = payload.category_ids.map(toPositiveInt).filter((id): id is number => id !== null);
    backend.categories = valid.map((id, idx) => ({ category_id: id, is_primary: idx === 0 }));
  }
  if (payload.member_ids !== undefined) {
    const valid = payload.member_ids.map(toPositiveInt).filter((id): id is number => id !== null);
    backend.members = valid.map((id) => ({ member_id: id, match_method: "manual" }));
  }
  return backend;
}

function mapCurationStatus(status: string): "MANUAL_PUBLISHED" | "PENDING_REVIEW" {
  const s = String(status || "").toUpperCase();
  if (s === "MANUAL_PUBLISHED") return "MANUAL_PUBLISHED";
  if (s === "PENDING_REVIEW") return "PENDING_REVIEW";
  return "MANUAL_PUBLISHED";
}

export async function createUnifiedManualArticle(
  payload: ManualArticleWritePayload,
): Promise<NewsArticleRow> {
  const title = String(payload.title ?? "").trim();
  const content = String(payload.content_clean ?? "").trim();

  if (title.length < MIN_TITLE_LENGTH) {
    throw new NewsApiError(400, "validation_error", `Judul terlalu pendek (min ${MIN_TITLE_LENGTH} karakter, dapat ${title.length}).`);
  }
  if (content.length < MIN_CONTENT_LENGTH) {
    throw new NewsApiError(400, "validation_error", `Isi artikel terlalu pendek (min ${MIN_CONTENT_LENGTH} karakter, dapat ${content.length}).`);
  }

  const backendPayload = toBackendCreatePayload({ ...payload, title, content_clean: content });
  if (process.env.NODE_ENV !== "production") console.log("[createUnifiedManualArticle] backend payload:", backendPayload);

  const res = await adminFetch<{ message: string; is_update: boolean; article: NewsArticleRow }>(
    "/news/articles",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(backendPayload) },
  );
  return res.article;
}

export async function updateUnifiedManualArticle(
  id: string,
  payload: Partial<ManualArticleWritePayload>,
): Promise<NewsArticleRow> {
  if (payload.title !== undefined) {
    const t = String(payload.title ?? "").trim();
    if (t.length < MIN_TITLE_LENGTH) {
      throw new NewsApiError(400, "validation_error", `Judul terlalu pendek (min ${MIN_TITLE_LENGTH} karakter).`);
    }
  }
  if (payload.content_clean !== undefined) {
    const c = String(payload.content_clean ?? "").trim();
    if (c.length < MIN_CONTENT_LENGTH) {
      throw new NewsApiError(400, "validation_error", `Isi artikel terlalu pendek (min ${MIN_CONTENT_LENGTH} karakter).`);
    }
  }

  const backendPayload = toBackendUpdatePayload(payload);
  if (process.env.NODE_ENV !== "production") console.log(`[updateUnifiedManualArticle] ${id} backend payload:`, backendPayload);

  const res = await adminFetch<{ message: string; article: NewsArticleRow }>(
    `/news/articles/${encodeURIComponent(id)}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(backendPayload) },
  );
  return res.article;
}

export async function deleteManualArticle(
  id: string,
  options?: { hard?: boolean },
): Promise<{
  id: string;
  hard_delete: boolean;
  title?: string;
  cluster_deleted?: boolean;
  thumbnail_deleted?: boolean;
  message: string;
}> {
  const hard = Boolean(options?.hard);
  const qs = hard ? "?hard=true" : "";
  return adminFetch(`/news/articles/${encodeURIComponent(id)}${qs}`, { method: "DELETE" });
}

// =====================================================
// UPLOAD THUMBNAIL
// =====================================================
async function detectImageMimeType(file: File): Promise<string | null> {
  try {
    const buffer = await file.slice(0, 12).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
    if (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) return "image/webp";
    return null;
  } catch {
    return null;
  }
}

export async function uploadNewsImage(file: File): Promise<{ path: string; url: string }> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new NewsApiError(400, "invalid_file_type", "Format gambar harus JPG, PNG, WebP, atau GIF.");
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new NewsApiError(400, "file_too_large", "Ukuran gambar maksimal 5 MB.");
  }

  const detectedMime = await detectImageMimeType(file);
  if (!detectedMime) {
    throw new NewsApiError(400, "invalid_image_content", "File bukan gambar valid (isi tidak sesuai format JPG/PNG/WebP/GIF).");
  }

  let uploadFile: File = file;
  if (detectedMime !== file.type) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[uploadNewsImage] MIME mismatch: browser="${file.type}", magic="${detectedMime}". Auto-correcting.`);
    }
    const correctedBlob = new Blob([await file.arrayBuffer()], { type: detectedMime });
    uploadFile = new File([correctedBlob], file.name, { type: detectedMime, lastModified: file.lastModified });
  }

  const form = new FormData();
  form.append("image", uploadFile);

  const res = await adminFetch<{
    url?: string; path?: string; bucket?: string; size?: number;
    content_type?: string; public_url?: string; thumbnail_url?: string;
  }>("/news/upload-thumbnail", { method: "POST", body: form });

  if (process.env.NODE_ENV !== "production") console.log("[uploadNewsImage] response:", res);

  const rawPath = String(res?.path ?? "");
  const candidates = [res?.url, res?.public_url, res?.thumbnail_url].filter(
    (v): v is string => typeof v === "string" && v.length > 0,
  );

  let finalUrl: string | null = null;
  for (const c of candidates) {
    const trimmed = c.trim();
    if (!trimmed) continue;
    if (REDACTED_URL_PATTERN.test(trimmed)) {
      if (process.env.NODE_ENV !== "production") console.warn("[uploadNewsImage] URL mengandung [redacted] — skip:", trimmed);
      continue;
    }
    if (/^https?:\/\//i.test(trimmed)) { finalUrl = trimmed; break; }
    const rebuilt = buildNewsImageUrl(trimmed);
    if (rebuilt) { finalUrl = rebuilt; break; }
  }
  if (!finalUrl && rawPath) finalUrl = buildNewsImageUrl(rawPath);

  if (!finalUrl) {
    throw new NewsApiError(500, "invalid_upload_url", `Endpoint upload tidak mengembalikan URL thumbnail yang valid. Response: ${JSON.stringify(res)}`);
  }

  return { path: rawPath || finalUrl, url: finalUrl };
}

// =====================================================
// MEDIA MONITORING — PUBLIC READ
// =====================================================
export async function fetchAllRowsPaginated<T>(
  tableName: string,
  selectCols = "*",
  orderCol = "id",
): Promise<T[]> {
  const client = requireConfiguredClient();
  const batchSize = 1000;
  let offset = 0;
  let allRows: T[] = [];

  while (true) {
    const { data, error } = await client
      .from<T>(tableName)
      .select(selectCols)
      .order(orderCol, { ascending: true })
      .range(offset, offset + batchSize - 1);

    if (error) throw new NewsApiError(500, "query_failed", `Gagal memuat ${tableName}: ${error.message}`);

    const rows = toArray<T>(data);
    if (rows.length === 0) break;

    allRows = allRows.concat(rows);
    if (rows.length < batchSize) break;

    offset += batchSize;
  }
  return allRows;
}

export async function loadReferenceTables(): Promise<{
  sourcesMap: Map<string, MediaSource>;
  factionsMap: Map<string, DprdFaction>;
  commissionsMap: Map<string, DprdCommission>;
}> {
  const client = requireConfiguredClient();
  const sourcesMap = new Map<string, MediaSource>();
  const factionsMap = new Map<string, DprdFaction>();
  const commissionsMap = new Map<string, DprdCommission>();

  const [sourcesRes, factionsRes, commissionsRes] = await Promise.all([
    client.from<MediaSource>("media_sources").select("id, name, domain, logo_url"),
    client.from<DprdFaction>("dprd_factions").select("*"),
    client.from<DprdCommission>("dprd_commissions").select("*"),
  ]);

  if (sourcesRes.error) console.warn("[news] Gagal memuat media_sources:", sourcesRes.error.message);
  if (factionsRes.error) console.warn("[news] Gagal memuat dprd_factions:", factionsRes.error.message);
  if (commissionsRes.error) console.warn("[news] Gagal memuat dprd_commissions:", commissionsRes.error.message);

  toArray<MediaSource>(sourcesRes.data).forEach((s) => {
    sourcesMap.set(String(s.id), s);
  });
  toArray<DprdFaction>(factionsRes.data).forEach((f) => {
    factionsMap.set(String(f.id), f);
  });
  toArray<DprdCommission>(commissionsRes.data).forEach((c) => {
    commissionsMap.set(String(c.id), c);
  });

  return { sourcesMap, factionsMap, commissionsMap };
}

export async function listDprdMembers(): Promise<DprdMember[]> {
  const client = requireConfiguredClient();
  let res = await client
    .from<DprdMember>("dprd_members")
    .select("*")
    .eq("is_active", true)
    .order("id", { ascending: true });

  if (res.error && isMissingTableError(res.error)) {
    res = await client
      .from<DprdMember>("members")
      .select("*")
      .eq("is_active", true)
      .order("id", { ascending: true });
  }
  if (res.error) throw new NewsApiError(500, "query_failed", res.error.message);
  return toArray<DprdMember>(res.data);
}

export async function listDprdCategories(): Promise<DprdCategory[]> {
  const client = getNewsSupabase();
  if (!client) return [];
  const { data, error } = await client
    .from<DprdCategory>("dprd_categories")
    .select("id, name, slug")
    .order("name", { ascending: true });
  if (error) {
    if (!isMissingTableError(error)) console.warn("[news] Gagal memuat dprd_categories:", error.message);
    return [];
  }
  return toArray<DprdCategory>(data);
}

export async function listArticleMentions(): Promise<ArticleMemberRow[]> {
  return fetchAllRowsPaginated<ArticleMemberRow>("article_members", "*", "id");
}

export async function listAllArticlesMeta(): Promise<NewsArticleRow[]> {
  return fetchAllRowsPaginated<NewsArticleRow>("articles", "*", "id");
}

export async function queryArticles(params: {
  page: number;
  pageSize: number;
  search?: string;
  sentiment?: "" | "positive" | "neutral" | "negative";
  curationStatus?: string;
  allowedIds?: string[] | null;
}): Promise<{ items: NewsArticleRow[]; total: number }> {
  const client = requireConfiguredClient();
  const from = (Math.max(1, params.page) - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = client
    .from<NewsArticleRow>("articles")
    .select("*", { count: "exact" })
    .order("published_at", { ascending: false })
    .range(from, to);

  const safeSearch = sanitizePostgrestSearch(params.search);
  if (safeSearch) {
    const kw = `%${safeSearch}%`;
    query = query.or(`title.ilike.${kw},excerpt.ilike.${kw},content_clean.ilike.${kw}`);
  }

  if (params.sentiment === "positive") query = query.gt("sentiment_score", 0.15);
  else if (params.sentiment === "negative") query = query.lt("sentiment_score", -0.15);
  else if (params.sentiment === "neutral") {
    query = query.or("and(sentiment_score.gte.-0.15,sentiment_score.lte.0.15),sentiment_score.is.null");
  }

  if (params.curationStatus === "ACTIVE_DEFAULT") {
    query = query.or("curation_status.neq.DISCARDED,curation_status.is.null");
  } else if (params.curationStatus === "PUBLISHED_ONLY") {
    query = query.in("curation_status", ["AUTO_PUBLISHED", "MANUAL_PUBLISHED"]);
  } else if (params.curationStatus === "MANUAL_ONLY") {
    query = query.like("curation_status", "MANUAL_%");
  } else if (params.curationStatus && params.curationStatus !== "ALL") {
    query = query.eq("curation_status", params.curationStatus);
  }

  if (params.allowedIds) {
    if (params.allowedIds.length === 0) return { items: [], total: 0 };
    if (params.allowedIds.length > 500) {
      console.warn(`[news] allowedIds berjumlah ${params.allowedIds.length}; dibatasi 500 untuk query server-side.`);
      query = query.in("id", params.allowedIds.slice(0, 500));
    } else {
      query = query.in("id", params.allowedIds);
    }
  }

  const { data, count, error } = await query;
  if (error) throw new NewsApiError(500, "query_failed", error.message);
  return { items: toArray<NewsArticleRow>(data), total: count ?? 0 };
}