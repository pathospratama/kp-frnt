// src/app/terms/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import {
  FileText,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
  Scale,
  Ban,
  Cloud,
  ArrowLeft,
  Clock,
  Mail,
  Globe,
  Database,
  Share2,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan",
  description:
    "Syarat dan Ketentuan penggunaan layanan DPRD Cloud — hak dan kewajiban pengguna serta penyedia layanan.",
  robots: { index: true, follow: true },
};

const LAST_UPDATED = "28 Desember 2026";
const CONTACT_EMAIL = "admin@dprdcloud.id";
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://clouddatadprd.vercel.app";

export default function TermsPage() {
  return (
    <div className="yudit-ambient min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--y-border)] bg-[var(--y-bg)]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-80"
          >
            <div className="y-gradient-brand y-glow-primary grid h-8 w-8 place-items-center rounded-lg">
              <Cloud size={16} className="text-white" fill="currentColor" />
            </div>
            <span className="text-[16px] font-bold tracking-tight text-[var(--y-text)]">
              DPRD<span className="y-gradient-text">Cloud</span>
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 py-1.5 text-xs font-semibold text-[var(--y-text)] transition-colors hover:bg-[var(--y-bg-hover)]"
          >
            <ArrowLeft size={13} />
            Kembali
          </Link>
        </div>
      </header>

      {/* Main */}
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero */}
        <div className="mb-10 text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[rgba(59,130,246,0.12)]">
            <Scale size={32} className="text-[#3b82f6]" />
          </div>
          <h1 className="mb-3 text-2xl font-bold tracking-tight text-[var(--y-text)] sm:text-3xl">
            Syarat &amp; Ketentuan
          </h1>
          <p className="mx-auto max-w-2xl text-sm text-[var(--y-text-dim)]">
            Harap baca Syarat dan Ketentuan ini dengan saksama sebelum
            menggunakan layanan DPRD Cloud. Dengan mengakses atau menggunakan
            Layanan, Anda menyetujui untuk terikat oleh ketentuan ini.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 py-1 text-[11px] text-[var(--y-text-mute)]">
            <Clock size={12} />
            Terakhir diperbarui: {LAST_UPDATED}
          </div>
        </div>

        {/* Content */}
        <div className="y-glass-strong space-y-8 rounded-2xl border border-[var(--y-border)] p-5 sm:p-8">
          <Section icon={<FileText size={18} />} title="1. Penerimaan Ketentuan">
            <p>
              Dengan mengakses, mendaftar, atau menggunakan DPRD Cloud
              (&ldquo;Layanan&rdquo;), Anda menyatakan telah membaca, memahami,
              dan menyetujui Syarat dan Ketentuan ini. Jika Anda tidak setuju,
              Anda tidak diperbolehkan menggunakan Layanan.
            </p>
            <p>
              Layanan ini disediakan oleh DPRD Cloud (&ldquo;kami&rdquo;,
              &ldquo;penyedia&rdquo;) melalui situs{" "}
              <a
                href={SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--y-primary)] underline underline-offset-2"
              >
                {SITE_URL}
              </a>
              .
            </p>
          </Section>

          <Section icon={<UserCheck size={18} />} title="2. Kelayakan Pengguna">
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Anda harus berusia minimal 13 tahun (atau usia dewasa menurut
                hukum yang berlaku di yurisdiksi Anda).
              </li>
              <li>
                Anda harus memiliki kapasitas hukum untuk menyetujui ketentuan
                ini.
              </li>
              <li>
                Jika Anda menggunakan Layanan atas nama organisasi, Anda
                menyatakan berwenang untuk mengikat organisasi tersebut.
              </li>
            </ul>
          </Section>

          <Section icon={<Database size={18} />} title="3. Akun & Keamanan">
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Anda bertanggung jawab menjaga kerahasiaan kredensial akun Anda.
              </li>
              <li>
                Anda bertanggung jawab atas semua aktivitas yang terjadi di bawah
                akun Anda.
              </li>
              <li>
                Segera laporkan kepada kami jika Anda mengetahui adanya
                penggunaan tidak sah atas akun Anda.
              </li>
              <li>
                Kami berhak menangguhkan atau menonaktifkan akun yang melanggar
                ketentuan ini.
              </li>
            </ul>
          </Section>

          <Section icon={<Share2 size={18} />} title="4. Integrasi Google Drive">
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Layanan memungkinkan Anda menghubungkan akun Google Drive melalui
                OAuth 2.0.
              </li>
              <li>
                Anda memberikan izin kepada kami untuk mengakses Google Drive
                Anda sesuai ruang lingkup yang diminta saat persetujuan.
              </li>
              <li>
                Anda dapat memutus koneksi akun Google Drive kapan saja melalui
                pengaturan Layanan atau pengaturan akun Google Anda.
              </li>
              <li>
                Penggunaan data Google Anda tunduk pada Kebijakan Privasi kami
                dan kebijakan Google yang berlaku.
              </li>
            </ul>
          </Section>

          <Section icon={<Ban size={18} />} title="5. Penggunaan yang Dilarang">
            <p>Anda setuju untuk tidak:</p>
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Mengunggah atau menyimpan konten yang melanggar hukum, berbahaya,
                atau melanggar hak pihak lain.
              </li>
              <li>
                Menggunakan Layanan untuk aktivitas yang merugikan, menipu, atau
                mengganggu.
              </li>
              <li>
                Mencoba mengakses sistem, data, atau akun pengguna lain tanpa
                izin.
              </li>
              <li>
                Menyalahgunakan API, melakukan scraping, atau membebani Layanan
                secara berlebihan (termasuk mengakali rate limit).
              </li>
              <li>
                Mengunggah malware, virus, atau kode berbahaya lainnya.
              </li>
              <li>
                Menggunakan Layanan untuk melanggar hukum yang berlaku di
                Indonesia atau yurisdiksi Anda.
              </li>
            </ul>
          </Section>

          <Section icon={<ShieldCheck size={18} />} title="6. Hak Kekayaan Intelektual">
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Layanan, termasuk kode, desain, dan konten milik kami, dilindungi
                oleh hak kekayaan intelektual.
              </li>
              <li>
                Anda mempertahankan kepemilikan atas konten dan file yang Anda
                unggah ke Layanan.
              </li>
              <li>
                Anda memberikan izin terbatas kepada kami untuk memproses,
                menyimpan, dan menampilkan konten Anda semata-mata untuk
                menyediakan Layanan.
              </li>
            </ul>
          </Section>

          <Section icon={<AlertTriangle size={18} />} title="7. Penafian & Batasan Tanggung Jawab">
            <p>
              Layanan disediakan &ldquo;sebagaimana adanya&rdquo; dan
              &ldquo;sebagaimana tersedia&rdquo;. Kami tidak menjamin bahwa
              Layanan akan bebas gangguan, bebas kesalahan, atau aman sepenuhnya.
            </p>
            <p>
              Sejauh diizinkan oleh hukum, kami tidak bertanggung jawab atas
              kerugian tidak langsung, insidental, khusus, atau konsekuensial yang
              timbul dari penggunaan atau ketidakmampuan menggunakan Layanan,
              termasuk kehilangan data atau keuntungan.
            </p>
            <p>
              Anda bertanggung jawab untuk menyimpan cadangan (backup) data
              penting Anda secara mandiri.
            </p>
          </Section>

          <Section icon={<Cloud size={18} />} title="8. Ketersediaan Layanan">
            <p>
              Kami berupaya menjaga ketersediaan Layanan, namun dapat melakukan
              pemeliharaan, pembaruan, atau penghentian sementara tanpa
              pemberitahuan sebelumnya. Kami tidak bertanggung jawab atas
              gangguan yang disebabkan oleh faktor di luar kendali kami, termasuk
              gangguan layanan pihak ketiga (Google Drive, hosting, jaringan).
            </p>
          </Section>

          <Section icon={<Scale size={18} />} title="9. Penghentian">
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Anda dapat berhenti menggunakan Layanan kapan saja.
              </li>
              <li>
                Kami dapat menangguhkan atau mengakhiri akses Anda jika Anda
                melanggar ketentuan ini atau jika diperlukan oleh hukum.
              </li>
              <li>
                Setelah penghentian, hak Anda untuk menggunakan Layanan berakhir,
                namun ketentuan tertentu (seperti batasan tanggung jawab) tetap
                berlaku.
              </li>
            </ul>
          </Section>

          <Section icon={<Globe size={18} />} title="10. Perubahan Ketentuan">
            <p>
              Kami dapat memperbarui Syarat dan Ketentuan ini dari waktu ke
              waktu. Perubahan akan berlaku sejak dipublikasikan di halaman ini.
              Penggunaan Layanan secara berkelanjutan setelah perubahan berarti
              Anda menyetujui ketentuan yang diperbarui.
            </p>
          </Section>

          <Section icon={<Scale size={18} />} title="11. Hukum yang Berlaku">
            <p>
              Ketentuan ini diatur oleh dan ditafsirkan sesuai dengan hukum
              Republik Indonesia. Setiap sengketa yang timbul akan diselesaikan
              secara musyawarah, dan jika tidak tercapai kesepakatan, akan
              diselesaikan melalui yurisdiksi yang berwenang di Indonesia.
            </p>
          </Section>

          <Section icon={<Mail size={18} />} title="12. Hubungi Kami">
            <p>
              Untuk pertanyaan terkait Syarat dan Ketentuan ini, silakan hubungi:
            </p>
            <p className="mt-2">
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="inline-flex items-center gap-1.5 text-[var(--y-primary)] underline underline-offset-2"
              >
                <Mail size={14} />
                {CONTACT_EMAIL}
              </a>
            </p>
          </Section>
        </div>

        {/* Footer Links */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--y-text-mute)]">
          <Link
            href="/privacy"
            className="underline underline-offset-2 hover:text-[var(--y-text)]"
          >
            Kebijakan Privasi
          </Link>
          <span>·</span>
          <Link
            href="/"
            className="underline underline-offset-2 hover:text-[var(--y-text)]"
          >
            Beranda
          </Link>
          <span>·</span>
          <span>© {new Date().getFullYear()} DPRD Cloud</span>
        </div>
      </main>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-[var(--y-text)]">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--y-bg-elev)] text-[var(--y-primary)]">
          {icon}
        </span>
        {title}
      </h2>
      <div className="space-y-2.5 text-sm leading-relaxed text-[var(--y-text-dim)]">
        {children}
      </div>
    </section>
  );
}