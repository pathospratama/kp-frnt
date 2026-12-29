// src/components/yudit/editor/editor-version-list.tsx
"use client";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api/client";

interface Version {
  id: number;
  created_at: string;
  author?: string;
}

export function EditorVersionList({ docId }: { docId: string }) {
  const [items, setItems] = useState<Version[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    api
      .get<Version[]>(`/docs/${docId}/versions`, { signal: ctrl.signal })
      // ⭐ FIX: destruct `{ data }` dari ApiResponse
      .then(({ data }) => setItems(data))
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          setErr(e instanceof ApiError ? e.message : "Gagal");
        }
      });
    return () => ctrl.abort();
  }, [docId]);

  if (err) return <div className="text-xs text-red-600">{err}</div>;

  return (
    <ul className="space-y-1 text-xs">
      {items.map((v) => (
        <li key={v.id} className="flex justify-between">
          <span>{new Date(v.created_at).toLocaleString("id-ID")}</span>
          <span className="text-slate-500">{v.author ?? "—"}</span>
        </li>
      ))}
    </ul>
  );
}