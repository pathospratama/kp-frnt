// src/lib/oauth-broadcast.ts
/**
 * Broadcast hasil OAuth dari popup/callback ke parent window.
 * Dipakai oleh /oauth-callback dan /drives (redirect handler).
 *
 * 3 channel sekaligus (redundansi):
 *  1. window.opener.postMessage (butuh window.opener, COOP-compatible)
 *  2. BroadcastChannel (same-origin, andal di modern browsers)
 *  3. localStorage event (fallback paling tua)
 */

export interface OAuthResult {
  success: boolean;
  error?: string;
}

const CHANNEL_NAME = "yudit:oauth";
const STORAGE_KEY = "yudit:oauth:result";

interface OAuthMessage extends OAuthResult {
  type: "oauth-result";
  ts: number;
}

/**
 * Broadcast hasil OAuth ke semua channel.
 * Selalu aman dipanggil — tidak throw jika channel tidak tersedia.
 */
export function broadcastOAuthResult(result: OAuthResult): void {
  if (typeof window === "undefined") return;

  const message: OAuthMessage = {
    type: "oauth-result",
    success: result.success,
    error: result.error,
    ts: Date.now(),
  };

  // ── Channel 1: postMessage ke parent
  try {
    const targetOrigin = window.location.origin;
    window.opener?.postMessage(message, targetOrigin);
  } catch {
    /* COOP block — abaikan */
  }

  // ── Channel 2: BroadcastChannel
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage(message);
      bc.close();
    }
  } catch {
    /* ignore */
  }

  // ── Channel 3: localStorage (fallback)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(message));
    // Hapus agar bisa broadcast ulang di masa depan
    setTimeout(() => {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }, 1000);
  } catch {
    /* ignore */
  }
}

/**
 * Subscribe ke hasil OAuth.
 * Mengembalikan cleanup function.
 *
 * @example
 * useEffect(() => subscribeOAuthResult((r) => {
 *   if (r.success) refreshDrives();
 * }), []);
 */
export function subscribeOAuthResult(
  handler: (result: OAuthResult) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const cleanups: Array<() => void> = [];

  // ── Channel 1: message event
  const onMessage = (e: MessageEvent) => {
    if (e.origin !== window.location.origin) return;
    const data = e.data as OAuthMessage | undefined;
    if (data?.type !== "oauth-result") return;
    handler({ success: data.success, error: data.error });
  };
  window.addEventListener("message", onMessage);
  cleanups.push(() => window.removeEventListener("message", onMessage));

  // ── Channel 2: BroadcastChannel
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (e) => {
        const data = e.data as OAuthMessage | undefined;
        if (data?.type !== "oauth-result") return;
        handler({ success: data.success, error: data.error });
      };
      cleanups.push(() => bc.close());
    }
  } catch {
    /* ignore */
  }

  // ── Channel 3: storage event
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      const data = JSON.parse(e.newValue) as OAuthMessage;
      if (data?.type !== "oauth-result") return;
      handler({ success: data.success, error: data.error });
    } catch {
      /* ignore */
    }
  };
  window.addEventListener("storage", onStorage);
  cleanups.push(() => window.removeEventListener("storage", onStorage));

  return () => cleanups.forEach((fn) => fn());
}