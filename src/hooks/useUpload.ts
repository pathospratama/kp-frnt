// src/hooks/useUpload.ts
"use client";

import { useCallback, useRef, useState } from "react";
import { uploadFile } from "@/services/uploadFile";
import type {
  UploadPhase,
  UploadProgress,
  UploadResult,
} from "@/types/upload";

// ────────────────────────────────────────────────────────────
// STATE
// ────────────────────────────────────────────────────────────
export interface UploadState {
  phase: UploadPhase;
  overallPercent: number;
  clientPercent: number;
  serverPercent: number;
  message: string;
  speedBps?: number;
  etaSeconds?: number;
  bytesUploaded?: number;
  bytesTotal?: number;
  elapsedSeconds?: number;
  fileName?: string;
  category?: string;
  isUploading: boolean;
  isDone: boolean;
  isError: boolean;
  isCancelled: boolean;
  retryable?: boolean;
}

const INITIAL: UploadState = {
  phase: "IDLE",
  overallPercent: 0,
  clientPercent: 0,
  serverPercent: 0,
  message: "",
  isUploading: false,
  isDone: false,
  isError: false,
  isCancelled: false,
};

// ────────────────────────────────────────────────────────────
// HOOK
// ────────────────────────────────────────────────────────────
export function useUpload(apiBaseUrl = "/api/proxy") {
  const [state, setState] = useState<UploadState>(INITIAL);
  const abortRef = useRef<AbortController | null>(null);
  const lastFileRef = useRef<{ file: File; folderId?: string } | null>(null);

  // ── Reset
  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    lastFileRef.current = null;
    setState(INITIAL);
  }, []);

  // ── Cancel
  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setState((s) => ({
      ...s,
      phase: "CANCELLED",
      message: "Upload dibatalkan.",
      isUploading: false,
      isCancelled: true,
    }));
  }, []);

  // ── Upload (delegasi ke services/uploadFile — TANPA api.get)
  const upload = useCallback(
    async (file: File, folderId?: string): Promise<UploadResult> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastFileRef.current = { file, folderId };

      setState({
        ...INITIAL,
        phase: "UPLOADING_TO_SERVER",
        fileName: file.name,
        bytesTotal: file.size,
        isUploading: true,
        message: "Mengunggah ke server…",
      });

      const result = await uploadFile(file, {
        apiBaseUrl,
        folderId,
        signal: controller.signal,
        onProgress: (p: UploadProgress) => {
          setState((s) => ({
            ...s,
            phase: p.phase,
            overallPercent: p.overallPercent,
            clientPercent: p.clientPercent,
            serverPercent: p.serverPercent,
            message: p.message,
            speedBps: p.speedBps,
            etaSeconds: p.etaSeconds,
            bytesUploaded: p.bytesUploaded,
            bytesTotal: p.bytesTotal ?? s.bytesTotal,
            elapsedSeconds: p.elapsedSeconds,
            fileName: p.fileName ?? s.fileName,
            category: p.category ?? s.category,
          }));
        },
      });

      // ── Update final state
      if (result.success) {
        setState((s) => ({
          ...s,
          phase: "DONE",
          overallPercent: 100,
          isUploading: false,
          isDone: true,
          message: "Upload selesai!",
        }));
      } else if (result.errorCode === "cancelled") {
        setState((s) => ({
          ...s,
          phase: "CANCELLED",
          isUploading: false,
          isCancelled: true,
          message: result.errorMessage ?? "Dibatalkan",
        }));
      } else {
        setState((s) => ({
          ...s,
          phase: "FAILED",
          isUploading: false,
          isError: true,
          message: result.errorMessage ?? "Upload gagal",
          retryable: result.retryable,
        }));
      }

      return result;
    },
    [apiBaseUrl],
  );

  // ── Retry
  const retry = useCallback(async (): Promise<UploadResult> => {
    const last = lastFileRef.current;
    if (!last) {
      return {
        success: false,
        errorMessage: "Tidak ada file untuk diulang.",
      };
    }
    return upload(last.file, last.folderId);
  }, [upload]);

  // ── Progress snapshot (untuk komponen yang butuh UploadProgress)
  const progress: UploadProgress = {
    phase: state.phase,
    overallPercent: state.overallPercent,
    clientPercent: state.clientPercent,
    serverPercent: state.serverPercent,
    message: state.message,
    speedBps: state.speedBps,
    etaSeconds: state.etaSeconds,
    bytesUploaded: state.bytesUploaded,
    bytesTotal: state.bytesTotal,
    elapsedSeconds: state.elapsedSeconds,
    fileName: state.fileName,
    category: state.category,
  };

  return {
    state,
    progress,
    upload,
    cancel,
    retry,
    reset,
  };
}