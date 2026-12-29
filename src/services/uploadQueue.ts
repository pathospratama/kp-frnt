// src/services/uploadQueue.ts
/**
 * Upload queue dengan concurrency control.
 * Cookie-based (tidak lagi pakai authToken).
 */

import type { UploadProgress, UploadResult } from "@/types/upload";

export interface QueueItem {
  id: string;
  file: File;
  status: "queued" | "uploading" | "done" | "failed" | "cancelled";
  progress?: UploadProgress;
  result?: UploadResult;
  error?: string;
}

export interface UploadQueueOptions {
  apiBaseUrl?: string;
  folderId?: string;
  concurrency?: number;
  onItemProgress?: (id: string, progress: UploadProgress) => void;
  onItemComplete?: (id: string, result: UploadResult) => void;
  onAllComplete?: (results: Map<string, UploadResult>) => void;
}

interface InternalItem extends QueueItem {
  abort: AbortController;
}

export class UploadQueue {
  private items: InternalItem[] = [];
  private active = 0;
  private readonly opts: Required<
    Pick<UploadQueueOptions, "apiBaseUrl" | "concurrency">
  > &
    UploadQueueOptions;

  constructor(opts: UploadQueueOptions = {}) {
    this.opts = {
      apiBaseUrl: "/api/proxy",
      concurrency: 2,
      ...opts,
    };
  }

  add(file: File): string {
    const id = crypto.randomUUID();
    this.items.push({
      id,
      file,
      status: "queued",
      abort: new AbortController(),
    });
    this.tick();
    return id;
  }

  cancel(id: string): void {
    const it = this.items.find((i) => i.id === id);
    if (!it) return;
    it.abort.abort();
    if (it.status === "queued") {
      it.status = "cancelled";
    }
  }

  cancelAll(): void {
    for (const it of this.items) {
      it.abort.abort();
      if (it.status === "queued") it.status = "cancelled";
    }
  }

  clearCompleted(): void {
    this.items = this.items.filter(
      (i) => i.status !== "done" && i.status !== "failed" && i.status !== "cancelled",
    );
  }

  getItems(): QueueItem[] {
    return this.items.map(
      ({ abort: _abort, ...rest }) => rest as QueueItem,
    );
  }

  private tick(): void {
    while (this.active < this.opts.concurrency) {
      const next = this.items.find((i) => i.status === "queued");
      if (!next) break;
      void this.run(next);
    }
  }

  private async run(item: InternalItem): Promise<void> {
    this.active++;
    item.status = "uploading";

    try {
      // Dynamic import untuk hindari circular dependency
      const { uploadFile } = await import("./uploadFile");
      const result = await uploadFile(item.file, {
        apiBaseUrl: this.opts.apiBaseUrl,
        folderId: this.opts.folderId,
        signal: item.abort.signal,
        onProgress: (p) => {
          item.progress = p;
          this.opts.onItemProgress?.(item.id, p);
        },
      });

      item.result = result;
      if (result.success) {
        item.status = "done";
      } else {
        item.status = result.errorCode === "cancelled" ? "cancelled" : "failed";
        item.error = result.errorMessage;
      }
      this.opts.onItemComplete?.(item.id, result);
    } catch (err) {
      item.status = "failed";
      item.error = (err as Error).message;
      this.opts.onItemComplete?.(item.id, {
        success: false,
        errorMessage: item.error,
      });
    } finally {
      this.active--;
      this.tick();
      if (this.items.every((i) => i.status !== "queued" && i.status !== "uploading")) {
        const map = new Map<string, UploadResult>();
        for (const it of this.items) {
          if (it.result) map.set(it.id, it.result);
        }
        this.opts.onAllComplete?.(map);
      }
    }
  }
}