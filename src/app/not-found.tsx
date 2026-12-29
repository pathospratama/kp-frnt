// src/app/not-found.tsx
import type { Metadata } from "next";
import ErrorState from "@/components/yudit/ui/error-state";

export const metadata: Metadata = {
  title: "404 — Halaman Tidak Ditemukan",
  description:
    "Halaman tidak ditemukan. Tautan mungkin salah, sudah dihapus, atau dipindahkan.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return <ErrorState code={404} />;
}