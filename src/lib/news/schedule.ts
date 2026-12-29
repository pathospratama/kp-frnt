// src/lib/news/schedule.ts
// Diselaraskan dengan jadwal GitHub Actions `scrape.yml` (cron: "17 */6 * * *" UTC).
// Jika Anda mengubah cron di `.github/workflows/scrape.yml`, cukup ubah dua konstanta ini.
export const SCRAPE_HOURS_UTC = [0, 6, 12, 18] as const;
export const SCRAPE_MINUTE_UTC = 17;

const WIB_TIMES_LABEL = SCRAPE_HOURS_UTC.map((h) => (h + 7) % 24)
  .sort((a, b) => a - b)
  .map((h) => `${String(h).padStart(2, "0")}.${String(SCRAPE_MINUTE_UTC).padStart(2, "0")}`)
  .join(", ");

export const SCRAPE_SCHEDULE_LABEL = `Otomatis setiap 6 jam via GitHub Actions (${WIB_TIMES_LABEL} WIB)`;

export function getNextScrapeRun(now: Date = new Date()): Date {
  for (const hourUtc of SCRAPE_HOURS_UTC) {
    const candidate = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        hourUtc,
        SCRAPE_MINUTE_UTC,
        0,
        0,
      ),
    );
    if (candidate.getTime() > now.getTime()) {
      return candidate;
    }
  }

  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      SCRAPE_HOURS_UTC[0],
      SCRAPE_MINUTE_UTC,
      0,
      0,
    ),
  );
}