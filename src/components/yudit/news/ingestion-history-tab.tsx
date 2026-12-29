// src/components/yudit/news/ingestion-history-tab.tsx
"use client";

import { useMemo } from "react";
import { CalendarDays } from "lucide-react";
import type { NewsArticleRow } from "@/lib/news/types";
import { formatDateWib, getDateKeyWib } from "@/lib/news/validation";

interface IngestionHistoryTabProps {
  articles: NewsArticleRow[];
}

export function IngestionHistoryTab({ articles }: IngestionHistoryTabProps) {
  const dailyMap = useMemo(() => {
    const map = new Map<string, { total: number; discarded: number }>();
    articles.forEach((a) => {
      const raw = a.scraped_at || a.created_at || a.published_at;
      const key = getDateKeyWib(raw);
      if (!key) return;
      if (!map.has(key)) map.set(key, { total: 0, discarded: 0 });
      const entry = map.get(key)!;
      entry.total += 1;
      if (a.curation_status === "DISCARDED") entry.discarded += 1;
    });
    return map;
  }, [articles]);

  const sortedDays = useMemo(
    () => Array.from(dailyMap.keys()).sort().reverse().slice(0, 30),
    [dailyMap],
  );

  return (
    <div className="space-y-4">
      <div className="y-glass flex items-center gap-2.5 rounded-2xl border border-[var(--y-border)] p-4">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-[rgba(59,130,246,0.12)]">
          <CalendarDays size={17} className="text-[var(--y-primary)]" />
        </div>
        <div>
          <h2 className="text-[15px] font-bold text-[var(--y-text)]">
            Riwayat Data Masuk Harian
          </h2>
          <p className="text-[11px] text-[var(--y-text-secondary)]">
            Rekapitulasi jumlah artikel yang masuk per hari (WIB) beserta artikel yang di-discard (30 hari aktif terakhir)
          </p>
        </div>
      </div>

      <div className="y-glass overflow-hidden rounded-2xl border border-[var(--y-border)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-[var(--y-border)] bg-[var(--y-bg-elev-2)]/60 text-[10px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
              <tr>
                <th className="px-3 py-2.5">Tanggal Artikel</th>
                <th className="px-3 py-2.5 text-right">Total Masuk</th>
                <th className="px-3 py-2.5 text-right">Discarded</th>
              </tr>
            </thead>
            <tbody>
              {sortedDays.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-10 text-center">
                    <CalendarDays
                      size={28}
                      className="mx-auto mb-2 text-[var(--y-text-mute)]"
                    />
                    <p className="text-[13px] font-semibold text-[var(--y-text)]">
                      Belum ada data harian
                    </p>
                  </td>
                </tr>
              ) : (
                sortedDays.map((dayStr) => {
                  const stat = dailyMap.get(dayStr)!;
                  const formatted = formatDateWib(`${dayStr}T12:00:00+07:00`, {
                    weekday: "short",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  });

                  return (
                    <tr
                      key={dayStr}
                      className="border-b border-[var(--y-border)]/60 last:border-0 hover:bg-[var(--y-bg-hover)]/40"
                    >
                      <td className="px-3 py-2.5 font-semibold text-[var(--y-text)]">
                        {formatted}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[var(--y-text)]">
                        {stat.total.toLocaleString("id-ID")}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {stat.discarded > 0 ? (
                          <span className="inline-flex rounded-full bg-[rgba(239,68,68,0.15)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--y-danger)]">
                            {stat.discarded.toLocaleString("id-ID")}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-[var(--y-bg-elev-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--y-text-mute)]">
                            0
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}