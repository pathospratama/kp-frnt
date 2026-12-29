// src/app/error/[code]/page.tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ErrorState, { ERROR_CONFIG } from "@/components/yudit/ui/error-state";

interface PageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const num = Number(code);
  const cfg = ERROR_CONFIG[num];
  return {
    title: cfg ? `${num} ${cfg.statusText}` : `Kesalahan ${code}`,
    description: cfg?.description ?? "Terjadi kesalahan.",
    robots: { index: false, follow: false },
  };
}

export default async function ErrorCodePage({ params }: PageProps) {
  const { code } = await params;
  const num = Number(code);

  // Hanya izinkan kode 4xx/5xx yang dikenal (atau range valid)
  if (!Number.isInteger(num) || num < 400 || num > 599) {
    notFound();
  }

  return <ErrorState code={num} />;
}