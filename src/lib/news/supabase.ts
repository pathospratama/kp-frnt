// src/lib/news/supabase.ts
/**
 * Client helper Sistem Berita — SEMUA akses lewat BFF (server).
 *
 * ⚠️ Tidak ada `NEXT_PUBLIC_SUPABASE_*` di sini. Anon key & URL Supabase
 * hanya hidup di server (Vercel / .env.local tanpa NEXT_PUBLIC_).
 *
 * Cara kerja:
 * - Client (browser) memanggil `/api/proxy/news-bridge/...`
 * - Route BFF meneruskan ke Supabase B dengan `apikey` server-side
 * - Tidak ada kredensial Supabase yang sampai ke browser
 */

// =====================================================
// BFF BASE
// =====================================================
export function getNewsBridgeBase(): string {
  return "/api/proxy/news-bridge";
}

export function getNewsRestUrl(table: string, query?: string): string {
  const clean = table.replace(/^\/+|\/+$/g, "");
  return `${getNewsBridgeBase()}/rest/v1/${clean}${query ? `?${query}` : ""}`;
}

export function getNewsStoragePublicUrl(bucket: string, path: string): string {
  const cleanBucket = bucket.replace(/^\/+|\/+$/g, "");
  const cleanPath = path.replace(/^\/+|\/+$/g, "");
  return `${getNewsBridgeBase()}/storage/v1/object/public/${cleanBucket}/${cleanPath}`;
}

// =====================================================
// CONFIG (client-safe)
// =====================================================
export function getNewsUrl(): string | null {
  return `${getNewsBridgeBase()}/storage/v1/object/public`.replace(/\/+$/, "");
}

export function getNewsThumbnailBucket(): string {
  return "news-thumbnails";
}

export function isNewsConfigured(): boolean {
  return true;
}

// =====================================================
// FETCH WITH TIMEOUT (untuk BFF)
// =====================================================
const REQUEST_TIMEOUT_MS = 30_000;

function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const externalSignal = init?.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return fetch(input, { ...init, signal: controller.signal, credentials: "include" })
    .finally(() => {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    });
}

// =====================================================
// QUERY RESULT TYPES
// =====================================================
export interface NewsQueryError {
  message: string;
  code?: string;
}

export interface NewsQueryResult<T> {
  data: T[] | T | null;
  error: NewsQueryError | null;
  count: number | null;
}

// =====================================================
// MINI SUPABASE CLIENT — lewat BFF
// =====================================================
type Filter =
  | { op: "eq"; col: string; val: unknown }
  | { op: "neq"; col: string; val: unknown }
  | { op: "gt"; col: string; val: unknown }
  | { op: "gte"; col: string; val: unknown }
  | { op: "lt"; col: string; val: unknown }
  | { op: "lte"; col: string; val: unknown }
  | { op: "like"; col: string; val: string }
  | { op: "ilike"; col: string; val: string }
  | { op: "in"; col: string; val: unknown[] }
  | { op: "is"; col: string; val: null | boolean }
  | { op: "or"; expr: string };

interface SelectOpts {
  count?: "exact" | "planned" | "estimated";
  head?: boolean;
}

interface OrderSpec {
  col: string;
  asc: boolean;
}

function enc(v: unknown): string {
  return encodeURIComponent(String(v ?? ""));
}

function buildQueryFromFilters(
  filters: Filter[],
  orders: OrderSpec[],
  rangeTuple: [number, number] | undefined,
  limitN: number | undefined,
  selectCols: string,
): string {
  const parts: string[] = [];

  parts.push(`select=${enc(selectCols)}`);

  for (const f of filters) {
    if (f.op === "eq") parts.push(`${enc(f.col)}=eq.${enc(f.val)}`);
    else if (f.op === "neq") parts.push(`${enc(f.col)}=neq.${enc(f.val)}`);
    else if (f.op === "gt") parts.push(`${enc(f.col)}=gt.${enc(f.val)}`);
    else if (f.op === "gte") parts.push(`${enc(f.col)}=gte.${enc(f.val)}`);
    else if (f.op === "lt") parts.push(`${enc(f.col)}=lt.${enc(f.val)}`);
    else if (f.op === "lte") parts.push(`${enc(f.col)}=lte.${enc(f.val)}`);
    else if (f.op === "like") parts.push(`${enc(f.col)}=like.${enc(f.val)}`);
    else if (f.op === "ilike") parts.push(`${enc(f.col)}=ilike.${enc(f.val)}`);
    else if (f.op === "in") {
      const list = f.val.map((x) => enc(x)).join(",");
      parts.push(`${enc(f.col)}=in.(${list})`);
    } else if (f.op === "is") {
      parts.push(`${enc(f.col)}=is.${f.val === null ? "null" : f.val}`);
    } else if (f.op === "or") {
      parts.push(`or=(${f.expr})`);
    }
  }

  for (const o of orders) {
    parts.push(`order=${enc(o.col)}.${o.asc ? "asc" : "desc"}`);
  }

  if (rangeTuple) {
    const [from, to] = rangeTuple;
    parts.push(`offset=${from}`);
    parts.push(`limit=${to - from + 1}`);
  } else if (limitN != null) {
    parts.push(`limit=${limitN}`);
  }

  return parts.join("&");
}

/**
 * Chainable builder — kompatibel dengan API Supabase minimal.
 *
 * ⚠️ Field internal diberi prefix `_` agar tidak bentrok dengan nama method
 *    `range(...)`. Method `range()` publik, field `_range` internal.
 */
class NewsQueryBuilder<T = Record<string, unknown>>
  implements PromiseLike<NewsQueryResult<T>>
{
  private _table: string;
  private _filters: Filter[] = [];
  private _orders: OrderSpec[] = [];
  private _rangeTuple?: [number, number];
  private _limitN?: number;
  private _selectCols = "*";
  private _countMode?: "exact" | "planned" | "estimated";
  private _isHead = false;
  private _isMaybeSingle = false;
  private _isSingle = false;

  constructor(table: string) {
    this._table = table;
  }

  select(cols = "*", opts?: SelectOpts): this {
    this._selectCols = cols;
    if (opts?.count) this._countMode = opts.count;
    if (opts?.head) this._isHead = true;
    return this;
  }

  eq(col: string, val: unknown): this {
    this._filters.push({ op: "eq", col, val });
    return this;
  }
  neq(col: string, val: unknown): this {
    this._filters.push({ op: "neq", col, val });
    return this;
  }
  gt(col: string, val: unknown): this {
    this._filters.push({ op: "gt", col, val });
    return this;
  }
  gte(col: string, val: unknown): this {
    this._filters.push({ op: "gte", col, val });
    return this;
  }
  lt(col: string, val: unknown): this {
    this._filters.push({ op: "lt", col, val });
    return this;
  }
  lte(col: string, val: unknown): this {
    this._filters.push({ op: "lte", col, val });
    return this;
  }
  like(col: string, val: string): this {
    this._filters.push({ op: "like", col, val });
    return this;
  }
  ilike(col: string, val: string): this {
    this._filters.push({ op: "ilike", col, val });
    return this;
  }
  in(col: string, val: unknown[]): this {
    this._filters.push({ op: "in", col, val });
    return this;
  }
  is(col: string, val: null | boolean): this {
    this._filters.push({ op: "is", col, val });
    return this;
  }
  or(expr: string): this {
    this._filters.push({ op: "or", expr });
    return this;
  }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }): this {
    this._orders.push({ col, asc: opts?.ascending !== false });
    return this;
  }

  /** ⚠️ Nama method `range` publik — field internal pakai `_rangeTuple` */
  range(from: number, to: number): this {
    this._rangeTuple = [from, to];
    return this;
  }

  limit(n: number): this {
    this._limitN = n;
    return this;
  }
  maybeSingle(): this {
    this._isMaybeSingle = true;
    return this;
  }
  single(): this {
    this._isSingle = true;
    return this;
  }

  private async _exec(): Promise<NewsQueryResult<T>> {
    const qs = buildQueryFromFilters(
      this._filters,
      this._orders,
      this._rangeTuple,
      this._limitN,
      this._selectCols,
    );

    const url = `${getNewsBridgeBase()}/rest/v1/${this._table}?${qs}`;
    const headers: Record<string, string> = { accept: "application/json" };
    if (this._countMode === "exact") headers["prefer"] = "count=exact";

    try {
      const res = await fetchWithTimeout(url, {
        method: this._isHead ? "HEAD" : "GET",
        headers,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        let msg = text || `HTTP ${res.status}`;
        try {
          const j = JSON.parse(text) as { message?: string; error?: string };
          msg = j.message ?? j.error ?? msg;
        } catch {
          /* ignore */
        }
        return {
          data: null,
          error: { message: msg, code: String(res.status) },
          count: null,
        };
      }

      const contentRange = res.headers.get("content-range") ?? "";
      let count: number | null = null;
      const m = contentRange.match(/\/(\d+|\*)$/);
      if (m && m[1] !== "*") count = Number(m[1]);

      if (this._isHead) {
        return { data: null, error: null, count };
      }

      const json = (await res.json()) as unknown;
      if (this._isMaybeSingle || this._isSingle) {
        const single = Array.isArray(json)
          ? ((json[0] ?? null) as T | null)
          : (json as T | null);
        return { data: single, error: null, count };
      }
      const arr = Array.isArray(json) ? (json as T[]) : ([json] as T[]);
      return { data: arr, error: null, count };
    } catch (err) {
      return {
        data: null,
        error: { message: (err as Error).message || "fetch failed" },
        count: null,
      };
    }
  }

  then<TResult1 = NewsQueryResult<T>, TResult2 = never>(
    onfulfilled?:
      | ((value: NewsQueryResult<T>) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?:
      | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
      | null,
  ): Promise<TResult1 | TResult2> {
    return this._exec().then(onfulfilled, onrejected);
  }
}

// =====================================================
// PUBLIC CLIENT
// =====================================================
export interface NewsSupabaseClient {
  from<T = Record<string, unknown>>(table: string): NewsQueryBuilder<T>;
}

/**
 * `getNewsSupabase()` — kompatibel API minimal.
 * Return type `NewsSupabaseClient` (non-null) supaya TS tidak mengira
 * returnnya `undefined`. Semua method `from()` mengembalikan builder chainable.
 */
export function getNewsSupabase(): NewsSupabaseClient {
  return {
    from<T = Record<string, unknown>>(table: string): NewsQueryBuilder<T> {
      return new NewsQueryBuilder<T>(table);
    },
  };
}

// =====================================================
// URL API BERITA (FastAPI bridge) — lewat BFF proxy
// =====================================================
export function getNewsApiUrl(): string | null {
  return "/api/proxy/news";
}

// =====================================================
// STORAGE / THUMBNAIL
// =====================================================
export function isNewsStorageThumbnail(url?: string | null): boolean {
  const raw = String(url ?? "").trim().toLowerCase();
  if (!raw) return false;
  const bucket = getNewsThumbnailBucket().toLowerCase();
  if (
    raw.includes(`/storage/v1/object/public/${bucket}/`) ||
    raw.includes(`/storage/v1/object/sign/${bucket}/`) ||
    raw.includes(`/storage/v1/render/image/public/${bucket}/`)
  ) {
    return true;
  }
  return raw.includes(
    `/api/proxy/news-bridge/storage/v1/object/public/${bucket}/`,
  );
}

export function getScrapeFunctionUrl(
  fnName: "scrape-status" | "scrape-trigger",
): string | null {
  return `${getNewsBridgeBase()}/functions/v1/${fnName}`;
}

// Re-export builder type — berguna untuk tipe di api.ts jika perlu
export type { NewsQueryBuilder };