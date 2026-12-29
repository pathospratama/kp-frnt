// src/app/global-error.tsx
"use client";

import ErrorState from "@/components/yudit/ui/error-state";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  console.error("[RootGlobalError]", error);
  return (
    <html lang="id">
      <body>
        <ErrorState code={500} hideBrand={false} />
      </body>
    </html>
  );
}