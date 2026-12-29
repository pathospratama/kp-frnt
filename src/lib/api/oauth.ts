// src/lib/api/oauth.ts
import { subscribeOAuthResult } from "@/lib/oauth-broadcast";

const PROXY_BASE = "/api/proxy";
const GOOGLE_OAUTH_PREFIX = "https://accounts.google.com/";
const OAUTH_TIMEOUT_MS = 5 * 60 * 1000;
const POPUP_POLL_MS = 400;
const CLOSE_GRACE_MS = 800;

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

export interface OAuthConnectResult {
  ok: boolean;
  error?: string;
  popup?: Window | null;
}

async function fetchGoogleAuthUrl(opts?: {
  returnTo?: string;
  state?: string;
}): Promise<{ ok: true; authUrl: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(buildGoogleConnectUrl(opts), {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      if (res.status === 401) return { ok: false, error: "unauthorized" };
      if (res.status === 403) return { ok: false, error: "forbidden" };
      const errData = (await res.json().catch(() => null)) as {
        detail?: string;
        message?: string;
      } | null;
      return {
        ok: false,
        error: errData?.detail || errData?.message || `http_${res.status}`,
      };
    }

    const data = (await res.json().catch(() => null)) as {
      auth_url?: unknown;
    } | null;

    if (
      typeof data?.auth_url !== "string" ||
      !data.auth_url.startsWith(GOOGLE_OAUTH_PREFIX)
    ) {
      return { ok: false, error: "invalid_auth_url" };
    }

    return { ok: true, authUrl: data.auth_url };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "network_error",
    };
  }
}

export function openOAuthPopup(opts?: {
  returnTo?: string;
  width?: number;
  height?: number;
}): Window | null {
  if (typeof window === "undefined") return null;
  const w = opts?.width ?? 500;
  const h = opts?.height ?? 650;
  const left = (window.screenLeft ?? 0) + (window.innerWidth - w) / 2;
  const top = (window.screenTop ?? 0) + (window.innerHeight - h) / 2;

  // Buka about:blank dulu agar tetap berada dalam user-gesture (tidak diblokir browser)
  const popup = window.open(
    "about:blank",
    "google-oauth",
    `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`,
  );

  if (popup) {
    try {
      popup.document.write(
        `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Menghubungkan Google Drive…</title></head>` +
          `<body style="margin:0;height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#0f172a;color:#cbd5e1;font-size:14px">` +
          `Menghubungkan ke Google…</body></html>`,
      );
      popup.document.close();
    } catch {
      /* ignore */
    }
  }

  return popup;
}

export async function redirectToGoogleConnect(opts?: {
  returnTo?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === "undefined") return { ok: false, error: "ssr" };
  const fetched = await fetchGoogleAuthUrl({ returnTo: opts?.returnTo });
  if (!fetched.ok) return fetched;
  window.location.href = fetched.authUrl;
  return { ok: true };
}

export async function connectGoogleDrive(opts?: {
  returnTo?: string;
  preferPopup?: boolean;
}): Promise<OAuthConnectResult> {
  if (typeof window === "undefined") return { ok: false, error: "ssr" };

  // WAJIB dipanggil sinkron sebelum await pertama agar popup tidak diblokir
  const popup =
    opts?.preferPopup === false ? null : openOAuthPopup({ returnTo: opts?.returnTo });

  const fetched = await fetchGoogleAuthUrl({ returnTo: opts?.returnTo });
  if (!fetched.ok) {
    try {
      popup?.close();
    } catch {
      /* ignore */
    }
    return { ok: false, error: fetched.error, popup: null };
  }

  // Fallback same-window jika popup diblokir atau preferPopup=false
  if (!popup) {
    window.location.href = fetched.authUrl;
    return { ok: false, error: "popup_blocked", popup: null };
  }

  if (popup.closed) {
    return { ok: false, error: "cancelled", popup: null };
  }

  return new Promise<OAuthConnectResult>((resolve) => {
    let settled = false;
    let closeGraceTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (result: OAuthConnectResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      clearInterval(pollClosedTimer);
      if (closeGraceTimer) clearTimeout(closeGraceTimer);
      unsubscribe();
      resolve(result);
    };

    const unsubscribe = subscribeOAuthResult((result) => {
      finish({
        ok: result.success,
        error: result.error,
        popup: null,
      });
    });

    const timeoutTimer = setTimeout(() => {
      try {
        if (!popup.closed) popup.close();
      } catch {
        /* ignore */
      }
      finish({ ok: false, error: "timeout", popup: null });
    }, OAUTH_TIMEOUT_MS);

    const pollClosedTimer = setInterval(() => {
      try {
        if (popup.closed && !closeGraceTimer) {
          // Beri jeda singkat supaya broadcast dari /oauth-callback sempat masuk
          closeGraceTimer = setTimeout(() => {
            finish({ ok: false, error: "cancelled", popup: null });
          }, CLOSE_GRACE_MS);
        }
      } catch {
        /* ignore cross-origin access */
      }
    }, POPUP_POLL_MS);

    try {
      popup.location.replace(fetched.authUrl);
    } catch {
      try {
        popup.close();
      } catch {
        /* ignore */
      }
      window.location.href = fetched.authUrl;
      finish({ ok: false, error: "popup_blocked", popup: null });
    }
  });
}

export const startGoogleConnect = connectGoogleDrive;
