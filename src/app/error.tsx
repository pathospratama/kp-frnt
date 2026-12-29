// src/app/error.tsx
"use client";

import { useEffect } from "react";
import ErrorState from "@/components/yudit/ui/error-state";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log ke konsol (atau kirim ke logger server jika ada)
    console.error("[GlobalError]", error);
  }, [error]);

  // Tentukan kode berdasarkan pesan/digest bila memungkinkan
  const code = inferErrorCode(error);

  return (
    <ErrorState
      code={code}
      title={code === 500 ? "Terjadi Kesalahan" : undefined}
      description={
        code === 500
          ? "Terjadi kesalahan tak terduga saat merender halaman ini. Silakan coba lagi."
          : undefined
      }
    />
  );
}

function inferErrorCode(error: Error & { digest?: string }): number {
  const msg = (error?.message ?? "").toLowerCase();
  if (msg.includes("401") || msg.includes("unauthorized")) return 401;
  if (msg.includes("403") || msg.includes("forbidden")) return 403;
  if (msg.includes("404") || msg.includes("not found")) return 404;
  if (msg.includes("503") || msg.includes("unavailable")) return 503;
  if (msg.includes("502") || msg.includes("bad gateway")) return 502;
  return 500;
}