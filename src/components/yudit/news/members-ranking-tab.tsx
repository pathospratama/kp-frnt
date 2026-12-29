// src/components/yudit/news/members-ranking-tab.tsx
"use client";

import { useMemo, useState } from "react";
import { Search, Users } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  DprdCommission,
  DprdFaction,
  DprdMember,
  MemberFilter,
  MemberStat,
} from "@/lib/news/types";
import { matchesCommission } from "@/lib/news/validation";
import { formatMemberDisplayName } from "@/lib/yudit/utils";

interface MembersRankingTabProps {
  members: DprdMember[];
  factionsMap: Map<string, DprdFaction>;
  commissionsMap: Map<string, DprdCommission>;
  memberStatsMap: Map<string, MemberStat>;
  statusFilter: MemberFilter["status"];
  onStatusFilterChange: (status: MemberFilter["status"]) => void;
  onFilterArticlesByMember: (memberId: string) => void;
}

export function MembersRankingTab({
  members,
  factionsMap,
  commissionsMap,
  memberStatsMap,
  statusFilter,
  onStatusFilterChange,
  onFilterArticlesByMember,
}: MembersRankingTabProps) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<MemberFilter["role"]>("ALL");
  const [komisi, setKomisi] = useState("");

  const sorted = useMemo(() => {
    return [...members].sort((a, b) => {
      const sa = memberStatsMap.get(String(a.id))?.count ?? 0;
      const sb = memberStatsMap.get(String(b.id))?.count ?? 0;
      if (sb !== sa) return sb - sa;
      return Number(a.id) - Number(b.id);
    });
  }, [members, memberStatsMap]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const komisiFilter = komisi.toLowerCase().trim();

    return sorted.filter((m) => {
      const fullName = formatMemberDisplayName(m).toLowerCase();
      const jabatan = (m.jabatan || m.leadership_role || "").toLowerCase();
      const factionObj = factionsMap.get(String(m.faction_id));
      const fraksi = (
        m.fraksi ||
        factionObj?.full_name ||
        factionObj?.short_name ||
        ""
      ).toLowerCase();
      const commObj = commissionsMap.get(String(m.commission_id));
      const komisiText = (
        m.komisi ||
        commObj?.name ||
        commObj?.code ||
        ""
      ).toLowerCase();

      const matchQuery =
        !q ||
        fullName.includes(q) ||
        jabatan.includes(q) ||
        fraksi.includes(q) ||
        komisiText.includes(q);

      const matchRole =
        role === "ALL" ||
        (role === "DPRD" && m.is_asn !== true) ||
        (role === "ASN" && m.is_asn === true);

      const matchKomisi =
        !komisiFilter ||
        (komisiFilter === "pimpinan"
          ? m.is_pimpinan === true ||
            jabatan.includes("ketua dprd") ||
            jabatan.includes("wakil ketua dprd")
          : matchesCommission(`${komisiText} ${jabatan}`, komisiFilter));

      return matchQuery && matchRole && matchKomisi;
    });
  }, [sorted, search, role, komisi, factionsMap, commissionsMap]);

  return (
    <div className="space-y-4">
      <div className="y-glass flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--y-border)] p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--y-text-mute)]"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, jabatan, atau fraksi…"
            className="h-9 border-[var(--y-border)] bg-[var(--y-bg-elev-2)] pl-8 text-[12px] text-[var(--y-text)]"
          />
        </div>

        <Select
          value={role}
          onValueChange={(v) => setRole(v as MemberFilter["role"])}
        >
          <SelectTrigger className="h-9 w-[190px] border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[12px] text-[var(--y-text)]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua (DPRD & Sekretariat)</SelectItem>
            <SelectItem value="DPRD">Anggota DPRD</SelectItem>
            <SelectItem value="ASN">Sekretariat DPRD (ASN)</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={komisi || "ALL"}
          onValueChange={(v) => setKomisi(v === "ALL" ? "" : v)}
        >
          <SelectTrigger className="h-9 w-[180px] border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[12px] text-[var(--y-text)]">
            <SelectValue placeholder="Semua Komisi" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Komisi / Pimpinan</SelectItem>
            <SelectItem value="PIMPINAN">Pimpinan DPRD</SelectItem>
            <SelectItem value="Komisi I">Komisi I</SelectItem>
            <SelectItem value="Komisi II">Komisi II</SelectItem>
            <SelectItem value="Komisi III">Komisi III</SelectItem>
            <SelectItem value="Komisi IV">Komisi IV</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) =>
            onStatusFilterChange(v as MemberFilter["status"])
          }
        >
          <SelectTrigger className="h-9 w-[175px] border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[12px] text-[var(--y-text)]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ACTIVE">Semua Artikel Aktif</SelectItem>
            <SelectItem value="PUBLISHED">Hanya Artikel Terbit</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="y-glass overflow-hidden rounded-2xl border border-[var(--y-border)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12px]">
            <thead className="border-b border-[var(--y-border)] bg-[var(--y-bg-elev-2)]/60 text-[10px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
              <tr>
                <th className="px-3 py-2.5">Peringkat</th>
                <th className="px-3 py-2.5">Nama Lengkap & Gelar</th>
                <th className="px-3 py-2.5">Jabatan / Komisi</th>
                <th className="px-3 py-2.5">Fraksi</th>
                <th className="px-3 py-2.5 text-right">Jumlah Berita</th>
                <th className="px-3 py-2.5">Berita Utama</th>
                <th className="px-3 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-10 text-center">
                    <Users
                      size={28}
                      className="mx-auto mb-2 text-[var(--y-text-mute)]"
                    />
                    <p className="text-[13px] font-semibold text-[var(--y-text)]">
                      Tidak ada anggota yang cocok
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--y-text-mute)]">
                      Coba ubah filter atau kata kunci.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((m, idx) => {
                  const stat = memberStatsMap.get(String(m.id)) ?? {
                    count: 0,
                    topTitle: "—",
                  };
                  const commObj = commissionsMap.get(String(m.commission_id));
                  const factionObj = factionsMap.get(String(m.faction_id));

                  const jabatanText = m.jabatan || m.leadership_role || "-";
                  const komisiText = m.komisi || commObj?.name || "";
                  const fraksiText = m.is_asn
                    ? "Sekretariat DPRD (ASN)"
                    : m.fraksi ||
                      factionObj?.full_name ||
                      factionObj?.short_name ||
                      "-";

                  return (
                    <tr
                      key={m.id}
                      className="border-b border-[var(--y-border)]/60 last:border-0 hover:bg-[var(--y-bg-hover)]/40"
                    >
                      <td className="px-3 py-2.5">
                        <strong>#{idx + 1}</strong>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <strong className="text-[var(--y-text)]">
                            {formatMemberDisplayName(m)}
                          </strong>
                          {m.is_pimpinan && (
                            <span className="rounded-full bg-[rgba(245,158,11,0.15)] px-2 py-0.5 text-[10px] font-semibold text-[#f59e0b]">
                              Pimpinan
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-[var(--y-text-dim)]">
                          {jabatanText}
                        </div>
                        {komisiText && komisiText !== jabatanText && (
                          <div className="text-[10px] text-[var(--y-text-mute)]">
                            {komisiText}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--y-text-dim)]">
                        {fraksiText}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="inline-flex rounded-full bg-[var(--y-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--y-primary)]">
                          {stat.count.toLocaleString("id-ID")}
                        </span>
                      </td>
                      <td className="max-w-[320px] px-3 py-2.5 text-[var(--y-text-dim)]">
                        <div className="line-clamp-2 text-[11px]">
                          {stat.topTitle}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onFilterArticlesByMember(String(m.id))}
                          className="inline-flex h-7 items-center rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-2.5 text-[11px] font-semibold text-[var(--y-text-dim)] hover:border-[var(--y-primary)] hover:text-[var(--y-text)]"
                        >
                          Lihat Berita
                        </button>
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