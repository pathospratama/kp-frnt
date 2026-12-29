// src/lib/news/validation.ts
import { z } from "zod";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function validateImageFile(file: {
  type: string;
  size: number;
}): string | null {
  if (!IMAGE_TYPES.has(file.type)) {
    return "Format gambar harus JPG, PNG, atau WebP.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Ukuran gambar maksimal 5 MB.";
  }
  return null;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isHttpUrl(trimmed) ? trimmed : null;
}

function isSafeImagePath(value: string): boolean {
  const segments = value.split("/");
  return (
    !value.includes("\\") &&
    !value.startsWith("/") &&
    segments.every(
      (segment) => !!segment && segment !== "." && segment !== "..",
    )
  );
}

export const manualArticleSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi."),
  slug: z
    .string()
    .trim()
    .regex(
      SLUG_PATTERN,
      "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.",
    )
    .refine(
      (value) => !value.startsWith("scraped-"),
      "Slug tidak boleh diawali scraped-.",
    ),
  summary: z.string().trim().min(1, "Ringkasan wajib diisi."),
  content: z
    .string()
    .trim()
    .min(1, "Konten artikel wajib diisi.")
    .refine(
      (value) => stripHtml(value).length > 0,
      "Konten artikel wajib diisi.",
    ),
  source_name: z.string().trim().min(1, "Nama sumber wajib diisi."),
  source_url: z
    .union([z.string().trim(), z.null()])
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed ? trimmed : null;
    })
    .refine(
      (value) => value === null || isHttpUrl(value),
      "URL sumber harus memakai http atau https.",
    ),
  published_at: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal terbit harus berformat YYYY-MM-DD."),
  categories: z
    .array(z.string())
    .transform((items) => [
      ...new Set(items.map((item) => item.trim()).filter(Boolean)),
    ])
    .pipe(z.array(z.string()).min(1, "Kategori wajib diisi.")),
  image_path: z
    .union([z.string().trim(), z.null()])
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed ? trimmed : null;
    })
    .refine(
      (value) => value === null || isSafeImagePath(value),
      "Path gambar tidak valid.",
    ),
});

// =====================================================
// MEDIA MONITORING — DATE, SECURITY & TEXT UTILITIES
// =====================================================

export function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    nbsp: " ",
    amp: "&",
    quot: '"',
    apos: "'",
    lt: "<",
    gt: ">",
    ldquo: "“",
    rdquo: "”",
    lsquo: "‘",
    rsquo: "’",
    ndash: "–",
    mdash: "—",
    hellip: "…",
  };

  return input
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-z]+);/gi, (full, name: string) => {
      const mapped = named[name.toLowerCase()];
      return mapped !== undefined ? mapped : full;
    });
}

export function stripHtmlTags(raw: unknown): string {
  if (!raw) return "";
  const withoutTags = String(raw)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<\/(p|div|br|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  return decodeHtmlEntities(withoutTags)
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function formatDateWib(
  value: string | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  },
): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    ...options,
  }).format(d);
}

/**
 * Mengembalikan kunci tanggal `YYYY-MM-DD` berdasarkan zona waktu WIB (`Asia/Jakarta`),
 * menghindari pergeseran hari UTC pada artikel yang terbit pukul 00.00–06.59 WIB.
 */
export function getDateKeyWib(
  value: string | Date | null | undefined,
): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);

  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return y && m && day ? `${y}-${m}-${day}` : null;
}

/**
 * Pencocokan komisi berbasis batas kata agar "Komisi I" tidak ikut mencocokkan
 * "Komisi II", "Komisi III", atau "Komisi IV".
 */
export function matchesCommission(rawText: string, filterValue: string): boolean {
  const f = filterValue.toLowerCase().trim();
  if (!f) return true;
  const text = rawText.toLowerCase();

  const patterns: Record<string, RegExp> = {
    "komisi i": /(?:^|[^a-z0-9])komisi[\s_-]*(?:i|1)(?:$|[^a-z0-9])/i,
    "komisi ii": /(?:^|[^a-z0-9])komisi[\s_-]*(?:ii|2)(?:$|[^a-z0-9])/i,
    "komisi iii": /(?:^|[^a-z0-9])komisi[\s_-]*(?:iii|3)(?:$|[^a-z0-9])/i,
    "komisi iv": /(?:^|[^a-z0-9])komisi[\s_-]*(?:iv|4)(?:$|[^a-z0-9])/i,
  };

  if (patterns[f]) {
    return patterns[f].test(text);
  }
  return text.includes(f);
}

export type NormalizedSentiment = "positive" | "neutral" | "negative";

export function normalizeSentiment(art: {
  sentiment?: unknown;
  sentiment_score?: number | null;
}): NormalizedSentiment {
  let rawVal = art?.sentiment;

  if (rawVal && typeof rawVal === "object" && !Array.isArray(rawVal)) {
    const obj = rawVal as Record<string, unknown>;
    rawVal =
      obj.label ||
      obj.sentiment ||
      obj.value ||
      obj.category ||
      obj.polarity ||
      "";
  } else if (Array.isArray(rawVal) && rawVal.length > 0) {
    rawVal = rawVal[0];
  }

  if (typeof rawVal === "number") {
    if (rawVal > 0.15) return "positive";
    if (rawVal < -0.15) return "negative";
    return "neutral";
  }

  const raw = String(rawVal || "").toLowerCase().trim();
  if (raw === "positive" || raw === "positif" || raw === "pos")
    return "positive";
  if (raw === "negative" || raw === "negatif" || raw === "neg")
    return "negative";
  if (raw === "neutral" || raw === "netral" || raw === "neu")
    return "neutral";

  if (art?.sentiment_score !== null && art?.sentiment_score !== undefined) {
    const sc = Number(art.sentiment_score);
    if (!Number.isNaN(sc)) {
      if (sc > 0.15) return "positive";
      if (sc < -0.15) return "negative";
    }
  }
  return "neutral";
}

export function resolveArticleImageUrl(art: Record<string, unknown>): string {
  if (!art) return "";
  const candidates = [
    art.thumbnail_url,
    art.image_url,
    art.og_image,
    art.lead_image_url,
    art.cover_image,
    art.media_url,
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    let url = String(raw).trim();
    if (
      !url ||
      url.toLowerCase() === "null" ||
      url.toLowerCase() === "none"
    )
      continue;
    if (url.startsWith("//")) url = "https:" + url;
    if (url.startsWith("http://")) url = url.replace(/^http:\/\//i, "https://");
    if (url.startsWith("https://") && isHttpUrl(url)) return url;
  }
  return "";
}

/**
 * Prioritaskan `content_clean` jika sudah berisi teks substansial (>= 150 karakter)
 * agar `raw_content` yang berisi menu/iklan tidak menang hanya karena lebih panjang.
 */
export function getArticleFullContent(art: Record<string, unknown>): string {
  if (!art) return "";
  const cleanPrimary = stripHtmlTags(art.content_clean);
  if (cleanPrimary.length >= 150) {
    return cleanPrimary;
  }

  const candidates = [
    art.content_clean,
    art.content,
    art.full_text,
    art.body,
    art.article_text,
    art.raw_content,
    art.excerpt,
    art.summary,
    art.description,
    art.snippet,
  ];

  let bestText = cleanPrimary;
  for (const c of candidates) {
    const cleaned = stripHtmlTags(c);
    if (cleaned.length > bestText.length) {
      bestText = cleaned;
    }
  }
  return bestText;
}

export function getArticleExcerpt(
  art: Record<string, unknown>,
  maxLen = 190,
): string {
  if (!art) return "";
  const shortCandidates = [
    art.excerpt,
    art.summary,
    art.description,
    art.snippet,
  ];
  for (const s of shortCandidates) {
    const cleaned = stripHtmlTags(s);
    if (cleaned && cleaned.length >= 25) {
      return cleaned.length > maxLen
        ? cleaned.slice(0, maxLen).trim() + "..."
        : cleaned;
    }
  }
  const full = getArticleFullContent(art);
  if (full) {
    return full.length > maxLen
      ? full.slice(0, maxLen).trim() + "..."
      : full;
  }
  return "Klik untuk membaca ringkasan dan tautan berita selengkapnya.";
}

const NON_BYLINE_ACRONYMS = new Set([
  "APBD",
  "DPRD",
  "RAPERDA",
  "PERDA",
  "WIB",
  "ASN",
  "PNS",
  "KPK",
  "RSUD",
  "OPD",
  "SKPD",
  "BUMN",
  "BUMD",
  "PAW",
  "BPS",
  "BPBD",
  "BMKG",
  "KPU",
  "BAWASLU",
  "PEMKAB",
  "PEMPROV",
  "TNI",
  "POLRI",
  "RI",
]);

export function formatArticleHtml(rawText: string): string {
  const clean = stripHtmlTags(rawText);
  if (!clean) {
    return `<p>Isi teks lengkap belum tersedia untuk artikel ini. Silakan baca langsung melalui tombol <strong>Baca di Portal Asli ↗</strong> di bawah.</p>`;
  }

  let bodyText = clean;
  let reporterTag = "";
  const bylineMatch = bodyText.match(
    /(\(([a-zA-Z][a-zA-Z0-9\/_-]{1,10})\))\s*$/,
  );
  if (bylineMatch) {
    const innerCode = bylineMatch[2].toUpperCase();
    if (!NON_BYLINE_ACRONYMS.has(innerCode)) {
      reporterTag = bylineMatch[1];
      bodyText = bodyText.slice(0, bylineMatch.index).trim();
    }
  }

  let datelineHtml = "";
  const datelineMatch = bodyText.match(
    /^([A-Z0-9.\s(),\/-]{4,45}\s*[–—-]\s*)/,
  );
  if (datelineMatch) {
    datelineHtml = `<span class="article-dateline">${escapeHtml(
      datelineMatch[1].trim(),
    )}</span> `;
    bodyText = bodyText.slice(datelineMatch[0].length).trim();
  }

  let rawParagraphs = bodyText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (rawParagraphs.length <= 2 && bodyText.length > 320) {
    const protectedText = bodyText.replace(
      /\b(Drs|Dra|Dr|Prof|Ir|Hj|H|KH|S\.E|S\.H|S\.Pd|S\.Sos|S\.IP|S\.Ag|S\.Kom|S\.T|M\.Si|M\.Pd|M\.H|M\.M|M\.Ag|No|Rp|dkk|dll|tsb|ybs|yth)\./gi,
      "$1__DOT__",
    );

    const sentences = protectedText
      .split(/(?<=[.!?]["”’]?)\s+(?=[A-Z“"‘'0-9])/)
      .map((s) => s.replace(/__DOT__/g, ".").trim())
      .filter(Boolean);

    rawParagraphs = [];
    let buffer: string[] = [];
    const transitionStarters =
      /^(Sementara itu|Di sisi lain|Selain itu|Ia menilai|Ia menambahkan|Ia berharap|Ia menegaskan|Menurutnya|Lebih lanjut|Tak hanya itu|Oleh karena itu|Dengan demikian|Dari sisi|Pada kesempatan|Adapun|Bahkan|Namun|Kendati demikian|Demi menopang|Dalam kesempatan|Ketua|Wakil Ketua|Sekretaris|Anggota|Fraksi|Komisi)/i;

    sentences.forEach((sentence, idx) => {
      const isQuote = /^[“"‘']/.test(sentence);
      const isTransition = transitionStarters.test(sentence);

      if (idx === 0) {
        buffer.push(sentence);
        return;
      }

      if (isQuote || isTransition || buffer.length >= 2) {
        if (buffer.length > 0) {
          rawParagraphs.push(buffer.join(" "));
          buffer = [];
        }
        if (isQuote) {
          rawParagraphs.push(sentence);
        } else {
          buffer.push(sentence);
        }
      } else {
        buffer.push(sentence);
      }
    });

    if (buffer.length > 0) {
      rawParagraphs.push(buffer.join(" "));
    }
  }

  const htmlBlocks = rawParagraphs.map((para, index) => {
    const trimmed = para.trim();
    const isPureQuote =
      /^[“"].+[”"]$/.test(trimmed) ||
      (/^[“"]/.test(trimmed) && trimmed.length > 70);

    if (isPureQuote && index > 0) {
      return `<blockquote class="article-quote">${escapeHtml(
        trimmed,
      )}</blockquote>`;
    }
    if (index === 0) {
      return `<p class="article-lead">${datelineHtml}${escapeHtml(
        trimmed,
      )}</p>`;
    }
    return `<p>${escapeHtml(trimmed)}</p>`;
  });

  if (reporterTag) {
    htmlBlocks.push(
      `<div class="article-byline-end">Pewarta: ${escapeHtml(
        reporterTag,
      )}</div>`,
    );
  }

  return htmlBlocks.join("");
}