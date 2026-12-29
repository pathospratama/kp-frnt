// src/app/berita/page.tsx
import type { Metadata } from "next";
import { BeritaPublicView } from "@/components/yudit/berita/berita-public-view";

export const metadata: Metadata = {
  title: "Berita DPRD",
  description:
    "Kabar terbaru DPRD Kabupaten Kuningan — liputan, kegiatan, dan informasi legislatif yang dirangkum dari berbagai sumber media.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "DPRD Cloud",
    title: "Berita DPRD — DPRD Cloud",
    description:
      "Kabar terbaru DPRD Kabupaten Kuningan — liputan, kegiatan, dan informasi legislatif.",
  },
};

export default function BeritaPage() {
  return <BeritaPublicView />;
}