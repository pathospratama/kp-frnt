// src/components/yudit/editor/editor-inner.tsx
"use client";
import { useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { api, ApiError } from "@/lib/api/client";

export function EditorInner({ docId }: { docId: string }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor({
    extensions: [StarterKit],
    content: "",
    onUpdate: () => { void scheduleSave(); },
  });

  // load raw
  useEffect(() => {
    let alive = true;
    api
      .get<{ content: string }>(`/docs/${docId}/raw`)
      // ⭐ FIX: destruct `{ data }` dari ApiResponse
      .then(({ data }) => {
        if (alive) editor?.commands.setContent(data.content ?? "");
      })
      .catch((e) => {
        if (alive) {
          setError(e instanceof ApiError ? e.message : "Gagal memuat");
        }
      });
    return () => {
      alive = false;
    };
  }, [docId, editor]);

  function scheduleSave() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      if (!editor) return;
      setSaving(true);
      try {
        await api.patch(`/docs/${docId}`, { content: editor.getHTML() });
        setError(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Gagal menyimpan");
      } finally {
        setSaving(false);
      }
    }, 1500);
  }

  // Cleanup timer saat unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div>
      {error && (
        <div className="mb-2 rounded bg-red-50 p-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {saving && (
        <div className="mb-2 text-xs text-slate-500">Menyimpan…</div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}