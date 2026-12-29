// src/lib/server/backend-client.ts
/**
 * Backend HTTP client untuk BFF proxy.
 *
 * Prinsip:
 * - Redirect 307/308 ditangani transparan oleh fetch (`redirect: "follow"`).
 * - JANGAN pakai `redirect: "manual"` — itu penyebab bug "redirect loop
 *   detected" palsu untuk redirect tunggal `/files` → `/files/`.
 * - Retry exponential backoff HANYA untuk method idempotent (GET/HEAD/PUT/DELETE)
 *   pada status 502/503/504 atau error jaringan/timeout.
 * - Timeout per-path: upload lebih lama dari request biasa.
 * - Logging ringkas: attempt + status (bukan full URL untuk hindari bocor host).
 */
import { logger } from "@/lib/server/logger";

// ────────────────────────────────────────────────────────────
// Konfigurasi environment
// ────────────────────────────────────────────────────────────
const BACKEND_URL = (process.env.BACKEND_URL ?? "").replace(/\/+$/, "");

export const BACKEND_CONFIGURED = Boolean(BACKEND_URL);

export const BACKEND_MAX_BYTES = Number(
  process.env.BACKEND_MAX_BYTES ?? String(200 * 1024 * 1024),
);

// ────────────────────────────────────────────────────────────
// Konstanta
// ────────────────────────────────────────────────────────────
const DEFAULT_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 5 * 60_000; // 5 menit untuk upload besar

const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "OPTIONS", "PUT", "DELETE"]);

const RETRYABLE_STATUS = new Set([502, 503, 504]);

const RETRYABLE_ERROR_MESSAGES = new Set([
  "backend_timeout",
  "backend_network_error",
]);

// ────────────────────────────────────────────────────────────
// Tipe opsi
// ────────────────────────────────────────────────────────────
export interface BackendFetchOptions extends Omit<RequestInit, "redirect"> {
  /** Override timeout default (ms). Upload pakai UPLOAD_TIMEOUT_MS. */
  timeoutMs?: number;
  /** Override jumlah retry (default: 2 untuk method idempotent, 0 untuk lainnya). */
  maxRetries?: number;
}

// ────────────────────────────────────────────────────────────
// Core
// ────────────────────────────────────────────────────────────
export async function backendFetch(
  path: string,
  opts: BackendFetchOptions = {},
): Promise<Response> {
  if (!BACKEND_CONFIGURED) {
    throw new Error("backend_not_configured");
  }

  const url = path.startsWith("http")
    ? path
    : `${BACKEND_URL}${path.startsWith("/") ? path : "/" + path}`;

  const method = (opts.method ?? "GET").toUpperCase();
  const isIdempotent = IDEMPOTENT_METHODS.has(method);
  const maxRetries = opts.maxRetries ?? (isIdempotent ? 2 : 0);

  const timeoutMs =
    opts.timeoutMs ??
    (path.includes("/upload") ? UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);

  // Strip opsi internal sebelum diteruskan ke fetch
  const { timeoutMs: _t, maxRetries: _r, ...fetchInit } = opts;

  let attempt = 0;
  let lastError: Error | null = null;

  while (attempt <= maxRetries) {
    const isRetry = attempt > 0;

    if (!isRetry) {
      logger.info("backend_fetch_attempt", {
        method,
        url: path, // log path saja, bukan full URL
        attempt: attempt + 1,
      });
    } else {
      logger.warn("backend_fetch_retry", {
        method,
        url: path,
        attempt: attempt + 1,
      });
    }

    try {
      const res = await fetchWithTimeout(url, {
        ...fetchInit,
        method,
        timeoutMs,
      });

      // Kalau bukan retryable (termasuk 4xx, atau 5xx non-retryable), return
      if (!RETRYABLE_STATUS.has(res.status) || !isIdempotent) {
        logger.info("backend_fetch_response", {
          method,
          path,
          status: res.status,
        });
        return res;
      }

      // 502/503/504 pada method idempotent → retry
      lastError = new Error(`backend_http_${res.status}`);
      logger.warn("backend_fetch_retryable_status", {
        method,
        path,
        status: res.status,
        attempt: attempt + 1,
      });
    } catch (err) {
      const e = err as Error;
      lastError = e;

      const isRetryable =
        RETRYABLE_ERROR_MESSAGES.has(e.message) ||
        e.name === "AbortError" ||
        e.name === "TimeoutError";

      if (!isRetryable || !isIdempotent) {
        logger.error("backend_fetch_error", {
          method,
          path,
          attempt: attempt + 1,
          err: e.message,
        });
        throw e;
      }

      logger.warn("backend_fetch_retryable_error", {
        method,
        path,
        attempt: attempt + 1,
        err: e.message,
      });
    }

    attempt++;
    if (attempt <= maxRetries) {
      // Exponential backoff: 200ms, 400ms
      await sleep(200 * 2 ** (attempt - 1));
    }
  }

  throw lastError ?? new Error("backend_fetch_exhausted");
}

// ────────────────────────────────────────────────────────────
// fetchWithTimeout — inti: `redirect: "follow"` + timeout via AbortController
// ────────────────────────────────────────────────────────────
async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs: number },
): Promise<Response> {
  const { timeoutMs, ...fetchInit } = init;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("backend_timeout", "TimeoutError"));
  }, timeoutMs);

  try {
    // ⭐ KUNCI: `redirect: "follow"`
    //    - Fetch akan follow 307/308 transparan (method + body dipertahankan).
    //    - Authorization header otomatis di-strip lintas-origin (aman).
    //    - Tidak ada false-positive "redirect loop" untuk redirect tunggal.
    //    - Kalau chain > 20 redirect (bawaan fetch), akan throw TypeError —
    //      itu benar-benar loop, biarkan error-nya naik.
    const res = await fetch(url, {
      ...fetchInit,
      signal: controller.signal,
      redirect: "follow",
    });

    return res;
  } catch (err) {
    const e = err as Error;

    if (e.name === "AbortError" || e.name === "TimeoutError") {
      throw Object.assign(new Error("backend_timeout"), { cause: e });
    }

    if (e.name === "TypeError" && /fetch/i.test(e.message)) {
      throw Object.assign(new Error("backend_network_error"), { cause: e });
    }

    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}