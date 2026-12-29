// src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
// ⭐ Tambah Sonner Toaster — untuk menampilkan toast dari `sonner` library
import { Toaster as SonnerToaster } from "sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "DPRD Cloud — Satu Cloud, Banyak Drive",
    template: "%s · DPRD Cloud",
  },
  description:
    "Satu cloud virtual, banyak Google Drive di belakangnya. Kelola, kategorikan, dan arsipkan dokumen dengan elegan.",
  keywords: [
    "DPRD Cloud",
    "Cloud Storage",
    "Google Drive",
    "File Management",
    "Dokumen",
  ],
  authors: [{ name: "DPRD Cloud" }],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon:
      "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>☁️</text></svg>",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "DPRD Cloud",
    title: "DPRD Cloud — Satu Cloud, Banyak Drive",
    description:
      "Satu cloud virtual, banyak Google Drive di belakangnya. Kelola, kategorikan, dan arsipkan dokumen dengan elegan.",
  },
  twitter: {
    card: "summary_large_image",
    title: "DPRD Cloud — Satu Cloud, Banyak Drive",
    description:
      "Satu cloud virtual, banyak Google Drive di belakangnya.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0b" },
  ],
};

/**
 * Anti-FOUC script — dieksekusi SEBELUM React hydration.
 * Membaca localStorage, resolve theme, set class + color-scheme.
 *
 * ⚠️ PENTING:
 * - Pakai `var` (bukan `let`/`const`) untuk kompatibilitas inline script.
 * - JANGAN baca token / user di sini. Hanya theme (UI-safe).
 * - Dijalankan sinkron di <head> agar tidak ada flash.
 */
const ANTI_FOUC_SCRIPT = `
(function() {
  try {
    var theme = localStorage.getItem('yudit_theme') || 'system';
    var resolved;
    if (theme === 'dark') {
      resolved = 'dark';
    } else if (theme === 'light') {
      resolved = 'light';
    } else {
      resolved = window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    var root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(resolved);
    root.style.colorScheme = resolved;
  } catch (e) {
    document.documentElement.classList.add('light');
    document.documentElement.style.colorScheme = 'light';
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        {/* Anti-FOUC: harus paling awal, sebelum CSS/JS lain */}
        <script
          dangerouslySetInnerHTML={{ __html: ANTI_FOUC_SCRIPT }}
          suppressHydrationWarning
        />
        {/* Preconnect ke domain Google (untuk OAuth popup) — tanpa kredensial */}
        <link rel="preconnect" href="https://accounts.google.com" />
        <link rel="dns-prefetch" href="https://accounts.google.com" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}

        {/* ⭐ Custom shadcn Toaster — untuk `useToast()` hook (kalau masih dipakai) */}
        <Toaster />

        {/* ⭐ Sonner Toaster — untuk `toast.success()` / `toast.error()` dari `sonner` */}
        <SonnerToaster
          position="top-center"
          richColors
          closeButton
          theme="system"
          toastOptions={{
            duration: 4000,
            style: {
              borderRadius: "12px",
            },
          }}
        />
      </body>
    </html>
  );
}