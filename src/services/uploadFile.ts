// src/services/uploadFile.ts
/**
 * Shared upload logic — dipakai oleh `useUpload` dan `UploadQueue`.
 *
 * Strategi:
 * - FASE 1 (client → server): pakai XHR untuk upload progress (fetch tidak support)
 * - FASE 2 (server → Drive): polling via fetch (XHR tidak perlu progress)
 *
 * TIDAK memakai `api.get` dari `lib/api/client` — agar tidak terpengaruh
 * kontrak `ApiResponse<T>` wrapper. Semua response di-parse manual.
 */

import type { UploadProgress, UploadResult } from "@/types/upload";

// ────────────────────────────────────────────────────────────
// TYPES
// ────────────────────────────────────────────────────────────
export interface UploadFileOptions {
  /** Base URL BFF — default "/api/proxy" */
  apiBaseUrl?: string;
  /** Folder tujuan (opsional) */
  folderId?: string;
  /** AbortSignal untuk cancel */
  signal?: AbortSignal;
  /** Callback progress realtime */
  onProgress?: (p: UploadProgress) => void;
  /** Override polling interval (ms) — default dari server */
  pollIntervalMs?: number;
  /** Max retry polling transient (default 5) */
  maxPollRetries?: number;
  /** Bobot fase 1 (default 40) */
  clientWeight?: number;
  /** Bobot fase 2 (default 60) */
  serverWeight?: number;
}

// Response backend longgar (defensif)
interface UploadInitLoose {
  job_id?: string;
  upload_token?: string;
  poll_url?: string;
  poll_interval_seconds?: number;
  phase?: string;
  message?: string;
  file_meta?: Record<string, unknown>;
  drive_email?: string;
  folder_name?: string;
  category?: string;
  [k: string]: unknown;
}

interface UploadStatusLoose {
  job_id?: string;
  phase?: string;
  progress_percent?: number;
  message?: string;
  file_name?: string;
  file_size?: number;
  file_type?: string;
  category?: string;
  bytes_uploaded?: number;
  bytes_total?: number;
  upload_speed_bps?: number;
  eta_seconds?: number;
  started_at?: string;
  updated_at?: string;
  elapsed_seconds?: number;
  file_meta?: Record<string, unknown>;
  drive_email?: string;
  folder_name?: string;
  error_code?: string;
  error_message?: string;
  retryable?: boolean;
  [k: string]: unknown;
}

// ────────────────────────────────────────────────────────────
// PUBLIC
// ────────────────────────────────────────────────────────────
export async function uploadFile(
  file: File,
  opts: UploadFileOptions = {},
): Promise<UploadResult> {
  const apiBaseUrl = opts.apiBaseUrl ?? "/api/proxy";
  const signal = opts.signal ?? new AbortController().signal;
  const clientWeight = opts.clientWeight ?? 40;
  const serverWeight = opts.serverWeight ?? 60;
  const maxPollRetries = opts.maxPollRetries ?? 5;

  const startedAt = Date.now();

  const emit = (
    phase: UploadProgress["phase"],
    overallPercent: number,
    clientPercent: number,
    serverPercent: number,
    message: string,
    extra: Partial<UploadProgress> = {},
  ) => {
    opts.onProgress?.({
      phase,
      overallPercent: clamp0to100(overallPercent),
      clientPercent: clamp0to100(clientPercent),
      serverPercent: clamp0to100(serverPercent),
      message,
      fileName: file.name,
      bytesTotal: file.size,
      elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
      ...extra,
    });
  };

  try {
    // ────────────────────────────────────────────────────────
    // FASE 1: Client → Server (XHR progress)
    // ────────────────────────────────────────────────────────
    emit("UPLOADING_TO_SERVER", 0, 0, 0, "Mengunggah ke server…");

    const formData = new FormData();
    formData.append("file", file);
    if (opts.folderId) formData.append("folder_id", opts.folderId);

    const initResp = (await xhrUpload(
      `${apiBaseUrl}/files/upload`,
      formData,
      signal,
      (pct) => {
        emit(
          "UPLOADING_TO_SERVER",
          (pct * clientWeight) / 100,
          pct,
          0,
          `Mengunggah ke server… ${pct}%`,
          { bytesUploaded: Math.round((pct / 100) * file.size) },
        );
      },
    )) as UploadInitLoose;

    // ────────────────────────────────────────────────────────
    // FALLBACK: single-phase (server langsung return file_meta)
    // ────────────────────────────────────────────────────────
    if (!initResp.job_id || !initResp.poll_url) {
      emit("DONE", 100, 100, 100, "Upload selesai!", {
        category: initResp.category,
        bytesUploaded: file.size,
      });
      return {
        success: true,
        fileMeta: initResp.file_meta ?? initResp,
        driveEmail: initResp.drive_email,
        folderName: initResp.folder_name,
      };
    }

    // ────────────────────────────────────────────────────────
    // FASE 2: Polling status
    // ────────────────────────────────────────────────────────
    emit(
      "RECEIVED",
      clientWeight,
      100,
      0,
      "File diterima server, memproses…",
      { bytesUploaded: file.size },
    );

    const pollPath = String(initResp.poll_url).replace(/^\/api\/proxy/, "");
    const pollInterval =
      opts.pollIntervalMs ??
      (Number(initResp.poll_interval_seconds) || 1) * 1000;

    let retries = 0;

    while (true) {
      if (signal.aborted) {
        return {
          success: false,
          errorCode: "cancelled",
          errorMessage: "Dibatalkan",
        };
      }

      await sleep(pollInterval);

      let status: UploadStatusLoose;
      try {
        status = await fetchJson(`${apiBaseUrl}${pollPath}`, signal);
        retries = 0;
      } catch (err) {
        const e = err as { status?: number; aborted?: boolean };
        if (e.aborted) {
          return {
            success: false,
            errorCode: "cancelled",
            errorMessage: "Dibatalkan",
          };
        }
        if ((e.status ?? 0) >= 500 && retries < maxPollRetries) {
          retries++;
          continue;
        }
        throw err;
      }

      const phase = (status.phase ??
        "UPLOADING_DRIVE") as UploadProgress["phase"];
      const serverPct = clamp0to100(status.progress_percent);
      const overall = clientWeight + (serverPct * serverWeight) / 100;

      emit(phase, overall, 100, serverPct, status.message ?? "", {
        speedBps: numOrUndef(status.upload_speed_bps),
        etaSeconds: numOrUndef(status.eta_seconds),
        bytesUploaded: numOrUndef(status.bytes_uploaded),
        bytesTotal: numOrUndef(status.bytes_total) ?? file.size,
        fileName: status.file_name ?? file.name,
        category: status.category,
      });

      if (phase === "DONE") {
        emit("DONE", 100, 100, 100, "Upload selesai!", {
          category: status.category,
          bytesUploaded: file.size,
          bytesTotal: file.size,
        });
        return {
          success: true,
          fileMeta: status.file_meta,
          driveEmail: status.drive_email,
          folderName: status.folder_name,
          jobId: status.job_id ?? initResp.job_id,
        };
      }

      if (phase === "FAILED" || phase === "CANCELLED") {
        return {
          success: false,
          errorCode: status.error_code,
          errorMessage:
            status.error_message ?? status.message ?? "Upload gagal",
          retryable: Boolean(status.retryable),
          jobId: status.job_id ?? initResp.job_id,
        };
      }
    }
  } catch (err) {
    if (signal.aborted) {
      return {
        success: false,
        errorCode: "cancelled",
        errorMessage: "Dibatalkan",
      };
    }
    const e = err as {
      detail?: string;
      message?: string;
      status?: number;
    };
    return {
      success: false,
      errorCode: "upload_failed",
      errorMessage: e.detail ?? e.message ?? "Upload gagal",
      retryable: (e.status ?? 0) >= 500,
    };
  }
}

// ────────────────────────────────────────────────────────────
// HELPERS
// ────────────────────────────────────────────────────────────
function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function clamp0to100(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

function numOrUndef(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

interface XhrError {
  status: number;
  detail: string;
  code: string;
  aborted?: boolean;
}

function xhrUpload(
  url: string,
  formData: FormData,
  signal: AbortSignal,
  onProgress: (pct: number) => void,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.withCredentials = true;

    const onAbort = () => {
      xhr.abort();
      reject({
        status: 0,
        detail: "Dibatalkan",
        code: "aborted",
        aborted: true,
      } as XhrError);
    };
    signal.addEventListener("abort", onAbort, { once: true });

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      signal.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText || "{}"));
        } catch {
          resolve(xhr.responseText);
        }
      } else {
        let detail = `Request gagal (${xhr.status})`;
        let code = "unknown";
        try {
          const j = JSON.parse(xhr.responseText) as Record<string, unknown>;
          detail =
            (typeof j.message === "string" && j.message) ||
            (typeof j.detail === "string" && j.detail) ||
            detail;
          code = typeof j.code === "string" ? j.code : code;
        } catch {
          /* ignore */
        }
        reject({ status: xhr.status, detail, code } as XhrError);
      }
    };

    xhr.onerror = () => {
      signal.removeEventListener("abort", onAbort);
      reject({
        status: 0,
        detail: "Tidak dapat terhubung ke server.",
        code: "network_error",
      } as XhrError);
    };

    xhr.ontimeout = () => {
      signal.removeEventListener("abort", onAbort);
      reject({
        status: 0,
        detail: "Permintaan timeout.",
        code: "timeout",
      } as XhrError);
    };

    xhr.send(formData);
  });
}

async function fetchJson(
  url: string,
  signal: AbortSignal,
): Promise<UploadStatusLoose> {
  const res = await fetch(url, { credentials: "include", signal });
  if (!res.ok) {
    let detail = `Request gagal (${res.status})`;
    let code = "unknown";
    try {
      const j = (await res.json()) as Record<string, unknown>;
      detail =
        (typeof j.message === "string" && j.message) ||
        (typeof j.detail === "string" && j.detail) ||
        detail;
      code = typeof j.code === "string" ? j.code : code;
    } catch {
      /* ignore */
    }
    throw { status: res.status, detail, code } as XhrError;
  }
  return (await res.json()) as UploadStatusLoose;
}