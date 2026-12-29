// src/components/yudit/editor/editor-shell.tsx
"use client";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

const EditorInner = dynamic(() => import("./editor-inner").then((m) => m.EditorInner), {
  ssr: false,
  loading: () => <div className="grid place-items-center py-16"><Loader2 className="animate-spin" /></div>,
});

export function EditorShell({ docId }: { docId: string }) {
  return <EditorInner docId={docId} />;
}