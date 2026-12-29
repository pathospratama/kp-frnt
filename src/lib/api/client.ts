// src/lib/api/client.ts
/**
 * API client — cookie-based (httpOnly), lewat BFF /api/proxy.
 */

// ────────────────────────────────────────────────────────────
// BASE URL
// ────────────────────────────────────────────────────────────
const API_BASE = (
  process.env.NEXT_PUBLIC_API_PROXY_URL || "/api/proxy"
).replace(/\/+$/, "");

export function getApiUrl(path?: string): string {
  if (!path) return API_BASE;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export const API_BASE_URL = API_BASE;
export const API_PROXY_BASE = API_BASE;

// ────────────────────────────────────────────────────────────
// ERROR (FIX: Tambah default parameter agar bisa dipanggil 1 argumen)
// ────────────────────────────────────────────────────────────
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;

  // ⭐ TAMBAHKAN 3 properti ini (opsional, untuk drive error handling):
  isDriveError?: boolean;
  driveEmail?: string;
  driveId?: string;

  constructor(
    status: number = 500,
    detail: string = "Terjadi kesalahan",
    code = "unknown",
  ) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

// ────────────────────────────────────────────────────────────
// TYPES
// ────────────────────────────────────────────────────────────
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";

export interface ApiResponse<T> {
  data: T;
  status: number;
  headers: Headers;
}

export type ResponseType = "json" | "blob" | "text" | "arrayBuffer";

export interface RequestOpts {
  params?: Record<string, unknown>;
  timeout?: number;
  signal?: AbortSignal;
  headers?: HeadersInit;
  responseType?: ResponseType;
  onUploadProgress?: (e: ProgressEvent) => void;
}

// ────────────────────────────────────────────────────────────
// HELPERS
// ────────────────────────────────────────────────────────────
function buildUrl(path: string, params?: Record<string, unknown>): string {
  const base = getApiUrl(path);
  if (!params) return base;

  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item !== undefined && item !== null) sp.append(k, String(item));
      }
    } else {
      sp.append(k, String(v));
    }
  }
  const qs = sp.toString();
  if (!qs) return base;
  return base.includes("?") ? `${base}&${qs}` : `${base}?${qs}`;
}

function parseHeaders(raw: string): Headers {
  const headers = new Headers();
  if (!raw) return headers;
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx > 0) {
      headers.append(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
    }
  }
  return headers;
}

function extractError(
  payload: unknown,
  status: number,
): { message: string; code: string } {
  if (payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;

    if (Array.isArray(p.detail)) {
      const msgs = p.detail
        .map((e: unknown) => {
          const err = e as Record<string, unknown>;
          const loc = Array.isArray(err.loc) ? err.loc.join(".") : "?";
          const msg = typeof err.msg === "string" ? err.msg : "invalid";
          return `${loc}: ${msg}`;
        })
        .join("; ");
      return {
        message: msgs || `Validation error (${status})`,
        code: "validation_error",
      };
    }

    const message =
      (typeof p.message === "string" && p.message) ||
      (typeof p.detail === "string" && p.detail) ||
      `Request gagal (${status})`;
    const code = typeof p.code === "string" ? p.code : "unknown";
    return { message, code };
  }
  if (typeof payload === "string" && payload) {
    return { message: payload.slice(0, 200), code: "unknown" };
  }
  return { message: `Request gagal (${status})`, code: "unknown" };
}

interface PreparedBody {
  body: BodyInit | undefined;
  contentType: string | null;
}

function prepareBody(method: HttpMethod, body: unknown): PreparedBody {
  if (
    method === "GET" ||
    method === "HEAD" ||
    body === undefined ||
    body === null
  ) {
    return { body: undefined, contentType: null };
  }

  if (body instanceof FormData) {
    return { body, contentType: null };
  }

  if (
    body instanceof Blob ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body) ||
    body instanceof URLSearchParams
  ) {
    return { body: body as BodyInit, contentType: null };
  }

  if (typeof body === "string") {
    return { body, contentType: "application/json" };
  }

  return {
    body: JSON.stringify(body),
    contentType: "application/json",
  };
}

async function fetchRequest<T>(
  method: HttpMethod,
  url: string,
  prepared: PreparedBody,
  opts: RequestOpts,
): Promise<ApiResponse<T>> {
  const headers = new Headers(opts.headers);

  if (prepared.contentType && !headers.has("content-type")) {
    headers.set("content-type", prepared.contentType);
  }

  const controller = new AbortController();
  const timeoutMs = opts.timeout ?? 60_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: prepared.body,
      credentials: "include",
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (opts.signal) opts.signal.removeEventListener("abort", onExternalAbort);

    const e = err as Error;
    if (e.name === "AbortError") {
      throw new ApiError(0, "Permintaan dibatalkan.", "aborted");
    }
    throw new ApiError(0, "Tidak dapat terhubung ke server.", "network_error");
  }
  clearTimeout(timer);
  if (opts.signal) opts.signal.removeEventListener("abort", onExternalAbort);

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    let parsed: unknown = errorText;
    try {
      parsed = JSON.parse(errorText);
    } catch {
      /* keep text */
    }
    const { message, code } = extractError(parsed, res.status);

    if (res.status === 422) {
      console.error("[api] 422 validation error:", {
        url,
        method,
        sentContentType: headers.get("content-type"),
        sentBody: prepared.body,
        backendResponse: parsed,
      });
    }

    throw new ApiError(res.status, message, code);
  }

  let data: unknown;
  if (res.status === 204) {
    data = null;
  } else if (opts.responseType === "blob") {
    data = await res.blob();
  } else if (opts.responseType === "arrayBuffer") {
    data = await res.arrayBuffer();
  } else if (opts.responseType === "text") {
    data = await res.text();
  } else if (opts.responseType === "json") {
    data = await res.json().catch(() => null);
  } else {
    const ct = res.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) {
      data = await res.json().catch(() => null);
    } else if (
      ct.startsWith("image/") ||
      ct.startsWith("video/") ||
      ct.startsWith("audio/") ||
      ct.includes("octet-stream") ||
      ct.includes("pdf")
    ) {
      data = await res.blob();
    } else {
      data = await res.text().catch(() => "");
    }
  }

  return { data: data as T, status: res.status, headers: res.headers };
}

function xhrRequest<T>(
  method: HttpMethod,
  url: string,
  prepared: PreparedBody,
  opts: RequestOpts,
): Promise<ApiResponse<T>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.withCredentials = true;

    if (opts.responseType === "blob") xhr.responseType = "blob";
    else if (opts.responseType === "arrayBuffer")
      xhr.responseType = "arraybuffer";

    if (opts.headers) {
      new Headers(opts.headers).forEach((v, k) => xhr.setRequestHeader(k, v));
    }
    if (prepared.contentType) {
      const hasCT = opts.headers && new Headers(opts.headers).has("content-type");
      if (!hasCT) xhr.setRequestHeader("content-type", prepared.contentType);
    }

    if (opts.timeout) xhr.timeout = opts.timeout;

    const onAbort = () => xhr.abort();
    if (opts.signal) {
      if (opts.signal.aborted) {
        reject(new ApiError(0, "Permintaan dibatalkan.", "aborted"));
        return;
      }
      opts.signal.addEventListener("abort", onAbort, { once: true });
    }

    if (opts.onUploadProgress) {
      xhr.upload.onprogress = opts.onUploadProgress;
    }

    xhr.onload = () => {
      if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
      const headers = parseHeaders(xhr.getAllResponseHeaders());

      if (xhr.status >= 200 && xhr.status < 300) {
        let data: unknown;
        if (xhr.responseType === "blob" || xhr.responseType === "arraybuffer") {
          data = xhr.response;
        } else {
          const text = xhr.responseText;
          const ct = headers.get("content-type") ?? "";
          if (ct.includes("application/json")) {
            try {
              data = JSON.parse(text || "null");
            } catch {
              data = text;
            }
          } else {
            data = text;
          }
        }
        resolve({ data: data as T, status: xhr.status, headers });
      } else {
        let text = "";
        try {
          text = xhr.responseText;
        } catch {
          /* noop */
        }
        let parsed: unknown = text;
        try {
          parsed = JSON.parse(text);
        } catch {
          /* keep */
        }
        const { message, code } = extractError(parsed, xhr.status);

        if (xhr.status === 422) {
          console.error("[api] 422 validation error (XHR):", {
            url,
            method,
            sentContentType: prepared.contentType,
            sentBody: prepared.body,
            backendResponse: parsed,
          });
        }

        reject(new ApiError(xhr.status, message, code));
      }
    };

    xhr.onerror = () => {
      if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
      reject(
        new ApiError(0, "Tidak dapat terhubung ke server.", "network_error"),
      );
    };

    xhr.ontimeout = () => {
      if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
      reject(new ApiError(0, "Permintaan timeout.", "timeout"));
    };

    xhr.onabort = () => {
      if (opts.signal) opts.signal.removeEventListener("abort", onAbort);
      reject(new ApiError(0, "Permintaan dibatalkan.", "aborted"));
    };

    xhr.send(
      (prepared.body as XMLHttpRequestBodyInit | null | undefined) ?? null,
    );
  });
}

async function request<T>(
  method: HttpMethod,
  path: string,
  body: unknown,
  opts: RequestOpts = {},
): Promise<ApiResponse<T>> {
  const url = buildUrl(path, opts.params);
  const prepared = prepareBody(method, body);

  if (opts.onUploadProgress && prepared.body !== undefined) {
    return xhrRequest<T>(method, url, prepared, opts);
  }

  return fetchRequest<T>(method, url, prepared, opts);
}

export const api = {
  get: <T = unknown>(
    path: string,
    opts?: RequestOpts,
  ): Promise<ApiResponse<T>> => request<T>("GET", path, undefined, opts),

  post: <T = unknown>(
    path: string,
    body?: unknown,
    opts?: RequestOpts,
  ): Promise<ApiResponse<T>> => request<T>("POST", path, body, opts),

  put: <T = unknown>(
    path: string,
    body?: unknown,
    opts?: RequestOpts,
  ): Promise<ApiResponse<T>> => request<T>("PUT", path, body, opts),

  patch: <T = unknown>(
    path: string,
    body?: unknown,
    opts?: RequestOpts,
  ): Promise<ApiResponse<T>> => request<T>("PATCH", path, body, opts),

  delete: <T = unknown>(
    path: string,
    opts?: RequestOpts,
  ): Promise<ApiResponse<T>> => request<T>("DELETE", path, undefined, opts),

  upload: <T = unknown>(
    path: string,
    formData: FormData,
    opts?: RequestOpts,
  ): Promise<ApiResponse<T>> => request<T>("POST", path, formData, opts),

  request,
};