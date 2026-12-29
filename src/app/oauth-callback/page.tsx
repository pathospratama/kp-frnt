// src/app/oauth-callback/page.tsx
"use client";

import { useEffect } from "react";
import { broadcastOAuthResult } from "@/lib/oauth-broadcast";

export default function OAuthCallbackPage() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const success = params.get("success") || params.get("oauth_success");
    const error = params.get("error") || params.get("oauth_error");

    const payload = {
      success: Boolean(success) && !error,
      error: error || undefined,
    };

    // Broadcast via 3 channel (postMessage, BroadcastChannel, localStorage)
    broadcastOAuthResult(payload);

    // Popup → tutup. Delay agar parent sempat terima pesan.
    if (window.opener) {
      const t = setTimeout(() => {
        try { window.close(); } catch { /* COOP */ }
      }, 500);
      return () => clearTimeout(t);
    }

    // Bukan popup → redirect ke /
    const t = setTimeout(() => {
      const q = new URLSearchParams();
      if (payload.success) q.set("oauth_success", "1");
      if (payload.error) q.set("oauth_error", payload.error);
      window.location.replace(`/?${q.toString()}`);
    }, 400);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="grid min-h-screen place-items-center bg-[var(--y-bg)]">
      <div className="text-center">
        <div className="mb-3 text-2xl">🔐</div>
        <div className="text-sm text-[var(--y-text-dim)]">
          Menyelesaikan autentikasi Google…
        </div>
      </div>
    </div>
  );
}