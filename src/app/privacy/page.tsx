// src/app/privacy/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import {
  ShieldCheck,
  Database,
  Lock,
  Share2,
  Cookie,
  UserCheck,
  Mail,
  Cloud,
  ArrowLeft,
  FileText,
  Clock,
  Globe,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description:
    "Kebijakan Privasi DPRD Cloud — bagaimana kami mengumpulkan, menggunakan, menyimpan, dan melindungi data Anda.",
  robots: { index: true, follow: true },
};

const LAST_UPDATED = "28 Desember 2026";
const CONTACT_EMAIL = "admin@dprdcloud.id";
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://clouddatadprd.vercel.app";

export default function PrivacyPage() {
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
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[rgba(16,185,129,0.12)]">
            <ShieldCheck size={32} className="text-[#10b981]" />
          </div>
          <h1 className="mb-3 text-2xl font-bold tracking-tight text-[var(--y-text)] sm:text-3xl">
            Kebijakan Privasi
          </h1>
          <p className="mx-auto max-w-2xl text-sm text-[var(--y-text-dim)]">
            Kami berkomitmen melindungi privasi dan keamanan data Anda.
            Kebijakan ini menjelaskan bagaimana DPRD Cloud mengumpulkan,
            menggunakan, dan melindungi informasi Anda.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 py-1 text-[11px] text-[var(--y-text-mute)]">
            <Clock size={12} />
            Terakhir diperbarui: {LAST_UPDATED}
          </div>
        </div>

        {/* Content */}
        <div className="y-glass-strong space-y-8 rounded-2xl border border-[var(--y-border)] p-5 sm:p-8">
          <Section
            icon={<FileText size={18} />}
            title="1. Pendahuluan"
          >
            <p>
              DPRD Cloud (&ldquo;Layanan&rdquo;, &ldquo;kami&rdquo;) adalah
              platform manajemen dokumen berbasis cloud yang memungkinkan
              pengguna menghubungkan beberapa akun Google Drive ke dalam satu
              antarmuka virtual. Kebijakan Privasi ini berlaku untuk situs web
              dan aplikasi DPRD Cloud di{" "}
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
            <p>
              Dengan menggunakan Layanan, Anda menyetujui praktik yang dijelaskan
              dalam kebijakan ini. Jika Anda tidak setuju, mohon untuk tidak
              menggunakan Layanan.
            </p>
          </Section>

          <Section icon={<Database size={18} />} title="2. Data yang Kami Kumpulkan">
            <p>Kami dapat mengumpulkan informasi berikut:</p>
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                <strong>Informasi Akun:</strong> nama, alamat email, nama
                pengguna, peran (role), dan kata sandi yang disimpan dalam bentuk
                hash.
              </li>
              <li>
                <strong>Informasi Google Drive (OAuth):</strong> alamat email
                akun Google yang Anda hubungkan, token akses/refresh untuk
                mengakses Google Drive atas izin Anda, serta metadata kuota
                penyimpanan.
              </li>
              <li>
                <strong>Data Dokumen &amp; File:</strong> nama file, tipe MIME,
                ukuran, kategori, metadata folder, dan isi file yang Anda unggah
                atau kelola.
              </li>
              <li>
                <strong>Data Aktivitas:</strong> riwayat unggah, pengeditan,
                tampilan halaman, interaksi berbagi (share), dan log teknis
                (alamat IP, user-agent, waktu akses).
              </li>
              <li>
                <strong>Cookie &amp; Penyimpanan Lokal:</strong> cookie sesi
                (<code>sid</code>, <code>uid</code>), preferensi tema, dan token
                sesi.
              </li>
            </ul>
          </Section>

          <Section icon={<Globe size={18} />} title="3. Penggunaan Google API & Data">
            <p>
              DPRD Cloud menggunakan <strong>Google OAuth 2.0</strong> untuk
              menghubungkan akun Google Drive Anda. Kami mematuhi{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--y-primary)] underline underline-offset-2"
              >
                Google API Services User Data Policy
              </a>
              , termasuk persyaratan <em>Limited Use</em>.
            </p>
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Kami hanya mengakses data Google Drive yang diperlukan untuk
                menyediakan fitur manajemen file (unggah, unduh, pratinjau,
                hapus, buat folder).
              </li>
              <li>
                Kami <strong>tidak</strong> menjual, menyewakan, atau membagikan
                data Google Anda kepada pihak ketiga untuk tujuan iklan atau
                pemasaran.
              </li>
              <li>
                Kami <strong>tidak</strong> menggunakan data Google Anda untuk
                melatih model kecerdasan buatan (AI) atau keperluan selain
                fungsi utama Layanan.
              </li>
              <li>
                Token OAuth disimpan dengan aman di server backend dan tidak
                pernah dikirim ke browser pengguna akhir.
              </li>
            </ul>
          </Section>

          <Section icon={<Lock size={18} />} title="4. Keamanan Data">
            <p>Kami menerapkan langkah-langkah keamanan teknis dan organisasi:</p>
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                Cookie sesi <code>httpOnly</code>, <code>secure</code>, dan
                berprefiks <code>__Host-</code> pada lingkungan produksi.
              </li>
              <li>
                Perlindungan CSRF (Cross-Site Request Forgery) dengan verifikasi
                origin dan header <code>Sec-Fetch-Site</code>.
              </li>
              <li>
                Rate limiting untuk mencegah penyalahgunaan dan serangan brute
                force.
              </li>
              <li>
                Sanitasi respons API untuk menghapus token, kata sandi, dan
                informasi sensitif sebelum mencapai browser.
              </li>
              <li>
                Header keamanan: CSP, HSTS, X-Frame-Options, X-Content-Type-Options,
                Referrer-Policy, dan Permissions-Policy.
              </li>
              <li>
                Enkripsi data saat transit menggunakan HTTPS/TLS.
              </li>
            </ul>
          </Section>

          <Section icon={<Share2 size={18} />} title="5. Berbagi Data dengan Pihak Ketiga">
            <p>
              Kami dapat membagikan data terbatas kepada penyedia layanan yang
              membantu operasional Layanan:
            </p>
            <ul className="ml-5 list-disc space-y-1.5">
              <li>
                <strong>Google LLC:</strong> untuk autentikasi OAuth dan operasi
                Google Drive.
              </li>
              <li>
                <strong>Supabase:</strong> untuk penyimpanan data modul berita
                dan aset terkait.
              </li>
              <li>
                <strong>Vercel:</strong> untuk hosting frontend dan fungsi
                serverless.
              </li>
              <li>
                <strong>Upstash Redis (opsional):</strong> untuk rate limiting.
              </li>
              <li>
                <strong>Penyedia backend (FastAPI):</strong> untuk pemrosesan
                autentikasi dan manajemen file.
              </li>
            </ul>
            <p>
              Kami tidak menjual data pribadi Anda. Kami dapat mengungkapkan data
              jika diwajibkan oleh hukum atau untuk melindungi hak, keamanan,
              dan properti kami.
            </p>
          </Section>

          <Section icon={<Cookie size={18} />} title="6. Cookie & Teknologi Serupa">
            <p>
              Kami menggunakan cookie dan penyimpanan lokal untuk:
            </p>
            <ul className="ml-5 list-disc space-y-1.5">
              <li>Menjaga sesi login Anda tetap aktif.</li>
              <li>Menyimpan preferensi tema (terang/gelap).</li>
              <li>Menganalisis penggunaan halaman secara agregat.</li>
            </ul>
            <p>
              Anda dapat mengatur atau menghapus cookie melalui pengaturan
              browser. Namun, menonaktifkan cookie esensial dapat membuat
              beberapa fitur tidak berfungsi.
            </p>
          </Section>

          <Section icon={<UserCheck size={18} />} title="7. Hak Anda">
            <p>Anda memiliki hak untuk:</p>
            <ul className="ml-5 list-disc space-y-1.5">
              <li>Mengakses dan memperbarui data profil Anda.</li>
              <li>Memutus koneksi akun Google Drive kapan saja.</li>
              <li>Menghapus file dan folder yang Anda kelola.</li>
              <li>Meminta penghapusan akun dan data terkait.</li>
              <li>Menarik persetujuan OAuth melalui pengaturan akun Google Anda.</li>
            </ul>
          </Section>

          <Section icon={<Clock size={18} />} title="8. Penyimpanan & Retensi Data">
            <p>
              Kami menyimpan data Anda selama akun Anda aktif atau selama
              diperlukan untuk menyediakan Layanan. Setelah akun dihapus, data
              dapat dihapus atau dianonimkan dalam jangka waktu yang wajar,
              kecuali diwajibkan lain oleh hukum.
            </p>
          </Section>

          <Section icon={<Globe size={18} />} title="9. Transfer Data Internasional">
            <p>
              Data Anda dapat diproses dan disimpan di server yang berlokasi di
              luar negara Anda, termasuk wilayah Singapura (region Vercel{" "}
              <code>sin1</code>) dan lokasi penyedia layanan lainnya. Kami
              memastikan langkah-langkah yang wajar untuk melindungi data selama
              transfer.
            </p>
          </Section>

          <Section icon={<UserCheck size={18} />} title="10. Privasi Anak">
            <p>
              Layanan ini tidak ditujukan untuk anak di bawah usia 13 tahun (atau
              usia minimum yang berlaku di yurisdiksi Anda). Kami tidak dengan
              sengaja mengumpulkan data pribadi anak-anak.
            </p>
          </Section>

          <Section icon={<FileText size={18} />} title="11. Perubahan Kebijakan">
            <p>
              Kami dapat memperbarui Kebijakan Privasi ini dari waktu ke waktu.
              Perubahan akan diumumkan di halaman ini dengan memperbarui tanggal
              &ldquo;Terakhir diperbarui&rdquo;. Penggunaan Layanan setelah
              perubahan berarti Anda menyetujui kebijakan yang diperbarui.
            </p>
          </Section>

          <Section icon={<Mail size={18} />} title="12. Hubungi Kami">
            <p>
              Jika Anda memiliki pertanyaan, kekhawatiran, atau permintaan terkait
              Kebijakan Privasi ini, silakan hubungi kami di:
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
            href="/terms"
            className="underline underline-offset-2 hover:text-[var(--y-text)]"
          >
            Syarat &amp; Ketentuan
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