// src/lib/api/oauth.ts
const PROXY_BASE = "/api/proxy";

export function buildGoogleConnectUrl(opts?: {
  returnTo?: string;
  state?: string;
}): string {
  const q = new URLSearchParams();
  if (opts?.returnTo) q.set("return_to", opts.returnTo);
  if (opts?.state) q.set("state", opts.state);
  const s = q.toString();
  return `${PROXY_BASE}/oauth/google/connect${s ? `?${s}` : ""}`;
}

export function openOAuthPopup(opts?: {
  returnTo?: string;
  width?: number;
  height?: number;
}): Window | null {
  if (typeof window === "undefined") return null;
  const w = opts?.width ?? 480;
  const h = opts?.height ?? 640;
  const left = (window.screenLeft ?? 0) + (window.innerWidth - w) / 2;
  const top = (window.screenTop ?? 0) + (window.innerHeight - h) / 2;
  return window.open(
    buildGoogleConnectUrl({ returnTo: opts?.returnTo }),
    "google-oauth",
    `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`,
  );
}

export function redirectToGoogleConnect(opts?: { returnTo?: string }): void {
  if (typeof window === "undefined") return;
  window.location.href = buildGoogleConnectUrl(opts);
}

// ⭐ Return `OAuthConnectResult` — kompatibel dengan drives-view.tsx
export interface OAuthConnectResult {
  ok: boolean;
  error?: string;
  /** Popup handle (kalau mode popup) */
  popup?: Window | null;
}

/**
 * Buka popup OAuth & tunggu hasil dari parent (via oauth-broadcast).
 * Fallback redirect same-window kalau popup diblokir.
 */
export async function connectGoogleDrive(opts?: {
  returnTo?: string;
  preferPopup?: boolean;
}): Promise<OAuthConnectResult> {
  if (typeof window === "undefined") return { ok: false, error: "ssr" };

  const popup = openOAuthPopup({ returnTo: opts?.returnTo });
  if (!popup) {
    // Popup diblokir → redirect same-window
    redirectToGoogleConnect({ returnTo: opts?.returnTo });
    return { ok: false, error: "popup_blocked" };
  }

  // Tunggu broadcast dari /drives atau /oauth-callback
  return new Promise<OAuthConnectResult>((resolve) => {
    const { subscribeOAuthResult } = require("@/lib/oauth-broadcast") as
      typeof import("@/lib/oauth-broadcast");
    const cleanup = subscribeOAuthResult((result) => {
      cleanup();
      resolve({
        ok: result.success,
        error: result.error,
        popup: null,
      });
    });

    // Timeout 5 menit
    setTimeout(() => {
      cleanup();
      resolve({ ok: false, error: "timeout", popup: null });
    }, 5 * 60 * 1000);
  });
}

export const startGoogleConnect = connectGoogleDrive;