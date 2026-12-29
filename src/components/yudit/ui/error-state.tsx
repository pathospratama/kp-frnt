// src/components/yudit/ui/error-state.tsx
"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Cloud,
  FileQuestion,
  Home,
  Lock,
  LogIn,
  RefreshCw,
  ServerCrash,
  WifiOff,
  type LucideIcon,
} from "lucide-react";

// =====================================================
// CONFIG PER STATUS CODE
// =====================================================
export interface ErrorConfig {
  code: number;
  statusText: string;
  title: string;
  description: string;
  Icon: LucideIcon;
  accent: string;          // warna utama
  accentSoft: string;      // background icon
  glow: string;            // glow shadow
  actions?: {
    home?: boolean;
    back?: boolean;
    retry?: boolean;
    login?: boolean;
  };
}

export const ERROR_CONFIG: Record<number, ErrorConfig> = {
  400: {
    code: 400,
    statusText: "Bad Request",
    title: "Permintaan Tidak Valid",
    description:
      "Server tidak dapat memahami permintaan Anda. Periksa kembali data yang dikirim atau coba dari awal.",
    Icon: AlertTriangle,
    accent: "#f59e0b",
    accentSoft: "rgba(245,158,11,0.14)",
    glow: "rgba(245,158,11,0.35)",
    actions: { back: true, home: true },
  },
  401: {
    code: 401,
    statusText: "Unauthorized",
    title: "Autentikasi Diperlukan",
    description:
      "Pengguna harus melakukan autentikasi. Sesi Anda mungkin telah berakhir — silakan masuk kembali.",
    Icon: LogIn,
    accent: "#f59e0b",
    accentSoft: "rgba(245,158,11,0.14)",
    glow: "rgba(245,158,11,0.35)",
    actions: { login: true, home: true },
  },
  403: {
    code: 403,
    statusText: "Forbidden",
    title: "Akses Ditolak",
    description:
      "Pengguna tidak memiliki izin akses. Anda tidak diperbolehkan membuka halaman atau sumber daya ini.",
    Icon: Lock,
    accent: "#ef4444",
    accentSoft: "rgba(239,68,68,0.14)",
    glow: "rgba(239,68,68,0.35)",
    actions: { back: true, home: true },
  },
  404: {
    code: 404,
    statusText: "Not Found",
    title: "Halaman Tidak Ditemukan",
    description:
      "Halaman tidak ditemukan. Tautan mungkin salah, sudah dihapus, atau dipindahkan ke lokasi lain.",
    Icon: FileQuestion,
    accent: "#3b82f6",
    accentSoft: "rgba(59,130,246,0.14)",
    glow: "rgba(59,130,246,0.35)",
    actions: { back: true, home: true },
  },
  500: {
    code: 500,
    statusText: "Internal Server Error",
    title: "Kesalahan Server Internal",
    description:
      "Terjadi kesalahan internal pada server. Tim kami sudah menerima laporan — silakan coba beberapa saat lagi.",
    Icon: ServerCrash,
    accent: "#ef4444",
    accentSoft: "rgba(239,68,68,0.14)",
    glow: "rgba(239,68,68,0.35)",
    actions: { retry: true, home: true },
  },
  502: {
    code: 502,
    statusText: "Bad Gateway",
    title: "Gateway Tidak Valid",
    description:
      "Gateway menerima respons tidak valid dari server upstream. Layanan backend mungkin sedang bermasalah.",
    Icon: WifiOff,
    accent: "#8b5cf6",
    accentSoft: "rgba(139,92,246,0.14)",
    glow: "rgba(139,92,246,0.35)",
    actions: { retry: true, home: true },
  },
  503: {
    code: 503,
    statusText: "Service Unavailable",
    title: "Layanan Tidak Tersedia",
    description:
      "Layanan sedang tidak tersedia. Server mungkin sedang dalam pemeliharaan atau kelebihan beban. Coba lagi nanti.",
    Icon: Cloud,
    accent: "#06b6d4",
    accentSoft: "rgba(6,182,212,0.14)",
    glow: "rgba(6,182,212,0.35)",
    actions: { retry: true, home: true },
  },
};

// Fallback untuk kode lain (4xx/5xx yang tidak terdaftar)
export function getErrorConfig(code: number): ErrorConfig {
  if (ERROR_CONFIG[code]) return ERROR_CONFIG[code];
  if (code >= 500) {
    return {
      ...ERROR_CONFIG[500],
      code,
      statusText: "Server Error",
      title: `Kesalahan Server (${code})`,
      description:
        "Terjadi kesalahan pada server saat memproses permintaan Anda. Silakan coba lagi.",
    };
  }
  return {
    ...ERROR_CONFIG[400],
    code,
    statusText: "Request Error",
    title: `Permintaan Tidak Valid (${code})`,
    description:
      "Permintaan Anda tidak dapat diproses. Periksa kembali atau coba dari awal.",
  };
}

// =====================================================
// PROPS
// =====================================================
interface ErrorStateProps {
  /** HTTP status code, mis. 404, 403, 500 */
  code?: number;
  /** Override title/description bila perlu */
  title?: string;
  description?: string;
  /** Sembunyikan header brand */
  hideBrand?: boolean;
  className?: string;
}

// =====================================================
// MAIN COMPONENT
// =====================================================
export function ErrorState({
  code = 404,
  title,
  description,
  hideBrand = false,
  className = "",
}: ErrorStateProps) {
  const router = useRouter();
  const cfg = useMemo(() => getErrorConfig(code), [code]);
  const finalTitle = title ?? cfg.title;
  const finalDesc = description ?? cfg.description;
  const { Icon } = cfg;

  // Fallback back-button: jika tidak ada history, arahkan ke home
  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  const handleRetry = () => {
    if (typeof window !== "undefined") window.location.reload();
  };

  const actions = cfg.actions ?? { back: true, home: true };

  // Document title
  useEffect(() => {
    const prev = document.title;
    document.title = `${code} ${cfg.statusText} · DPRD Cloud`;
    return () => {
      document.title = prev;
    };
  }, [code, cfg.statusText]);

  return (
    <div
      className={`yudit-ambient grid min-h-screen place-items-center p-4 sm:p-6 ${className}`}
    >
      {/* Background decorative blobs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.6 }}
          transition={{ duration: 1.2 }}
          className="absolute -left-32 -top-32 h-96 w-96 rounded-full blur-3xl"
          style={{ background: cfg.accentSoft }}
        />
        <motion.div
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          transition={{ duration: 1.2, delay: 0.15 }}
          className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full blur-3xl"
          style={{ background: cfg.accentSoft }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 24 }}
        className="y-glass-strong y-glow-soft relative z-10 w-full max-w-lg rounded-3xl border border-[var(--y-border)] p-6 text-center sm:p-8"
      >
        {/* Brand */}
        {!hideBrand && (
          <div className="mb-6 flex items-center justify-center gap-2.5">
            <div className="y-gradient-brand y-glow-primary grid h-9 w-9 place-items-center rounded-xl">
              <Cloud size={20} className="text-white" fill="currentColor" />
            </div>
            <div className="text-[18px] font-bold tracking-tight text-[var(--y-text)]">
              DPRD<span className="y-gradient-text">Cloud</span>
            </div>
          </div>
        )}

        {/* Illustration */}
        <ErrorIllustration cfg={cfg} />

        {/* Status Code */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mt-5 flex items-center justify-center gap-2"
        >
          <span
            className="font-mono text-5xl font-extrabold tracking-tight sm:text-6xl"
            style={{
              color: cfg.accent,
              textShadow: `0 0 32px ${cfg.glow}`,
            }}
          >
            {cfg.code}
          </span>
        </motion.div>

        {/* Status Text badge */}
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--y-text-mute)]">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: cfg.accent }}
          />
          {cfg.statusText}
        </div>

        {/* Title */}
        <h1 className="mt-4 text-lg font-bold text-[var(--y-text)] sm:text-xl">
          {finalTitle}
        </h1>

        {/* Description */}
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--y-text-dim)]">
          {finalDesc}
        </p>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {actions.back && (
            <button
              type="button"
              onClick={handleBack}
              className="y-focus inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-4 text-sm font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
            >
              <ArrowLeft size={15} />
              Kembali
            </button>
          )}

          {actions.retry && (
            <button
              type="button"
              onClick={handleRetry}
              className="y-gradient-brand y-glow-primary inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-all hover:-translate-y-0.5"
            >
              <RefreshCw size={15} />
              Coba Lagi
            </button>
          )}

          {actions.login && (
            <button
              type="button"
              onClick={() => router.replace("/")}
              className="y-gradient-brand y-glow-primary inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-all hover:-translate-y-0.5"
            >
              <LogIn size={15} />
              Masuk
            </button>
          )}

          {actions.home !== false && (
            <button
              type="button"
              onClick={() => router.replace("/")}
              className="y-focus inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-4 text-sm font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
            >
              <Home size={15} />
              Ke Beranda
            </button>
          )}
        </div>

        {/* Footer hint */}
        <div className="mt-6 text-[11px] text-[var(--y-text-mute)]">
          Jika masalah berlanjut, hubungi administrator layanan.
        </div>
      </motion.div>
    </div>
  );
}

// =====================================================
// ILLUSTRATION (animasi)
// =====================================================
function ErrorIllustration({ cfg }: { cfg: ErrorConfig }) {
  const { Icon } = cfg;
  return (
    <div className="relative mx-auto h-28 w-28">
      {/* Outer ring pulse */}
      <motion.div
        aria-hidden
        className="absolute inset-0 rounded-full"
        style={{
          background: `radial-gradient(circle at center, ${cfg.accentSoft} 0%, transparent 70%)`,
        }}
        animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Orbiting dot */}
      <motion.div
        aria-hidden
        className="absolute inset-0"
        animate={{ rotate: 360 }}
        transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
      >
        <div
          className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full"
          style={{ background: cfg.accent, boxShadow: `0 0 12px ${cfg.glow}` }}
        />
      </motion.div>

      {/* Center icon */}
      <motion.div
        initial={{ scale: 0.85, rotate: -6 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        className="absolute inset-4 grid place-items-center rounded-2xl border border-[var(--y-border)]"
        style={{
          background: cfg.accentSoft,
          boxShadow: `0 8px 32px ${cfg.glow}`,
        }}
      >
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
        >
          <Icon size={40} strokeWidth={1.75} style={{ color: cfg.accent }} />
        </motion.div>
      </motion.div>
    </div>
  );
}

// =====================================================
// DEFAULT EXPORT (untuk kemudahan import)
// =====================================================
export default ErrorState;