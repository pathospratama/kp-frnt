// src/lib/news/types.ts

export type ScrapeRunStatus = "running" | "success" | "partial" | "failed";

export type CurationStatus =
  | "MANUAL_PUBLISHED"
  | "MANUAL_DRAFT"
  | "MANUAL_ARCHIVED"
  | "MANUAL_HIDDEN"
  | "AUTO_PUBLISHED"
  | "PENDING_REVIEW"
  | "PUBLISHED"
  | "ARCHIVED"
  | "REJECTED"
  | "HIDDEN"
  | "DISCARDED";

export type ManualArticleStatus =
  | "MANUAL_PUBLISHED"
  | "MANUAL_DRAFT"
  | "MANUAL_ARCHIVED";

export const PROTECTED_CURATION_STATUSES = [
  "MANUAL_PUBLISHED",
  "MANUAL_DRAFT",
  "MANUAL_ARCHIVED",
  "MANUAL_HIDDEN",
  "ARCHIVED",
  "REJECTED",
  "HIDDEN",
  "PUBLISHED",
] as const;

export function isManualCurationStatus(status?: string | null): boolean {
  return String(status ?? "")
    .trim()
    .toUpperCase()
    .startsWith("MANUAL_");
}

export function isProtectedCurationStatus(status?: string | null): boolean {
  const s = String(status ?? "")
    .trim()
    .toUpperCase();
  if (!s) return false;
  return (
    s.startsWith("MANUAL_") ||
    (PROTECTED_CURATION_STATUSES as readonly string[]).includes(s)
  );
}

export interface ManualArticle {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  content: string;
  source_name: string | null;
  source_url: string | null;
  published_at: string;
  categories: string[];
  image_path: string | null;
  image_url?: string | null;
  curation_status?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at?: string | null;
}

export type ManualArticleRow = ManualArticle;

export interface ManualArticleInput {
  slug: string;
  title: string;
  summary: string;
  content: string;
  source_name: string;
  source_url?: string | null;
  published_at: string;
  categories: string[];
  image_path?: string | null;
}

export type ManualArticleUpdate = Partial<Omit<ManualArticleInput, "slug">>;

/** Payload tulis untuk tabel terpadu `articles` di Supabase B melalui FastAPI bridge. */
export interface ManualArticleWritePayload {
  title: string;
  content_clean: string;
  excerpt?: string | null;
  canonical_url?: string | null;
  source_name?: string | null;
  author?: string | null;
  thumbnail_url?: string | null;
  published_at?: string | null;
  curation_status: ManualArticleStatus;
  member_ids?: string[];
  category_ids?: Array<string | number>;
  matched_keywords?: string[];
}

export interface ScrapedArticle {
  id: string;
  url: string;
  title: string;
  published_at: string | null;
  summary: string | null;
  source: string | null;
  image: string | null;
  payload: Record<string, unknown> | null;
  scraped_at?: string | null;
}

// Kompatibel dengan kolom aktual tabel `scrape_runs` (`run_id`, `articles_saved`, `partial`)
// maupun skema lama (`id`, `found`, `inserted`, `updated`).
export interface ScrapeRun {
  id: string;
  run_id?: string | null;
  started_at: string;
  finished_at: string | null;
  status: ScrapeRunStatus;
  found: number;
  inserted: number;
  updated: number;
  articles_saved?: number | null;
  duration_seconds?: number | null;
  sources_total?: number | null;
  sources_ok?: number | null;
  sources_failed?: number | null;
  error: string | null;
  error_message?: string | null;
}

export interface ScrapeStatus {
  lastRun: ScrapeRun | null;
  lastArticleAt: string | null;
  isRunLogStale: boolean;
  nextRunAt: string;
  manualCount: number;
  manualPublishedCount?: number;
  manualDraftCount?: number;
  manualArchivedCount?: number;
  scrapedCount: number;
  runError?: string | null;
}

export type ScrapeStatusSummary = ScrapeStatus;

export interface NewsSession {
  id: string;
  email: string | null;
  isAdmin: boolean;
  userId?: string;
  newsRole?: string | null;
  expiresAt?: string | null;
}

export interface NewsSessionState {
  session: NewsSession | null;
  loading: boolean;
  error: string | null;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface NewsListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  category?: string;
  source?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface ManualArticleFilters {
  search?: string;
  category?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: "published_at" | "created_at" | "title";
  sortOrder?: "asc" | "desc";
}

export interface ScrapedArticleFilters {
  search?: string;
  source?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: "published_at" | "scraped_at" | "title";
  sortOrder?: "asc" | "desc";
}

export interface NewsPagination {
  page: number;
  pageSize: number;
  total: number;
}

export type NewsTab =
  | "archive"
  | "members"
  | "analytics"
  | "runs"
  | "manual"
  | "scraped";

export type ManualArticleFormMode = "create" | "edit";

export interface NewsLoginState {
  open: boolean;
  loading: boolean;
  error: string | null;
}

export interface NewsApiErrorShape {
  message: string;
  status?: number;
  code?: string;
}

export type NewsApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: NewsApiErrorShape };

export type NewsAdminRoute =
  | "/health"
  | "/manual"
  | `/manual/${string}`
  | "/images";

export interface NewsAdminHealth {
  ok: boolean;
  version?: string;
  time?: string;
}

export interface NewsImageUploadResult {
  path: string;
  publicUrl: string;
}

export interface NewsConfig {
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  apiUrl: string | null;
  thumbnailBucket: string;
  isConfigured: boolean;
}

export interface ScrapeSchedule {
  nextRunAt: string;
  timezone: "Asia/Jakarta";
  hourLocal: number;
  minuteLocal: number;
}

export type NewsArticle =
  | ({ origin: "manual" } & ManualArticle)
  | ({ origin: "scraped" } & ScrapedArticle);

export function isManualArticle(
  a: NewsArticle,
): a is { origin: "manual" } & ManualArticle {
  return a.origin === "manual";
}

export function isScrapedArticle(
  a: NewsArticle,
): a is { origin: "scraped" } & ScrapedArticle {
  return a.origin === "scraped";
}

export interface NewsArticleRow {
  [key: string]: unknown;
  id: string | number;
  title: string;
  canonical_url: string | null;
  url_hash?: string | null;
  published_at: string | null;
  source_id: string | number | null;
  sentiment: string | number | Record<string, unknown> | null;
  sentiment_score: number | null;
  relevance_score: number | null;
  curation_status: string | null;
  matched_keywords?: string[] | null;
  excerpt: string | null;
  summary: string | null;
  description: string | null;
  snippet: string | null;
  content: string | null;
  content_clean: string | null;
  full_text: string | null;
  body: string | null;
  article_text: string | null;
  raw_content: string | null;
  thumbnail_url: string | null;
  image_url: string | null;
  og_image: string | null;
  lead_image_url: string | null;
  cover_image: string | null;
  media_url: string | null;
  author: string | null;
  created_at: string | null;
  updated_at?: string | null;
  scraped_at: string | null;
}

export interface DprdMember {
  id: string | number;
  full_name: string;
  gelar: string | null;
  jabatan: string | null;
  leadership_role: string | null;
  fraksi: string | null;
  faction_id: string | number | null;
  komisi: string | null;
  commission_id: string | number | null;
  is_pimpinan: boolean | null;
  is_asn: boolean | null;
  is_active: boolean | null;
}

export interface DprdCategory {
  id: string | number;
  name: string;
  slug: string;
}

export interface ArticleMemberRow {
  id: string | number;
  article_id: string | number;
  member_id: string | number;
}

export interface DprdFaction {
  id: string | number;
  full_name: string | null;
  short_name: string | null;
}

export interface DprdCommission {
  id: string | number;
  name: string | null;
  code: string | null;
}

export interface MediaSource {
  id: string | number;
  name: string;
  domain: string | null;
  logo_url: string | null;
}

export interface MemberStat {
  count: number;
  topTitle: string;
  bestScore: number;
  bestTime: number;
}

export interface SentimentBucket {
  positive: number;
  neutral: number;
  negative: number;
}

export interface ArticleFilter {
  search: string;
  memberId: string;
  sentiment: "" | "positive" | "neutral" | "negative";
  curationStatus:
    | "ACTIVE_DEFAULT"
    | "PUBLISHED_ONLY"
    | "PENDING_REVIEW"
    | "MANUAL_ONLY"
    | "MANUAL_PUBLISHED"
    | "MANUAL_DRAFT"
    | "MANUAL_ARCHIVED"
    | "ALL";
}

export interface MemberFilter {
  search: string;
  role: "ALL" | "DPRD" | "ASN";
  komisi: string;
  status: "ACTIVE" | "PUBLISHED";
}