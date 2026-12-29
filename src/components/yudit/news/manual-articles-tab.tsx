// src/components/yudit/news/manual-articles-tab.tsx
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  AlertTriangle,
  ExternalLink,
  Image as ImageIcon,
  Info,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  buildNewsImageUrl,
  createUnifiedManualArticle,
  deleteManualArticle,
  isUsableImageUrl,
  listDprdCategories,
  resolveArticleThumbnail,
  updateUnifiedManualArticle,
  uploadNewsImage,
} from "@/lib/news/api";
import {
  isManualCurationStatus,
  type DprdCategory,
  type DprdMember,
  type ManualArticleWritePayload,
  type MediaSource,
  type NewsArticleRow,
} from "@/lib/news/types";
import { formatDateWib } from "@/lib/news/validation";

interface ManualArticlesTabProps {
  articles: NewsArticleRow[];
  members: DprdMember[];
  sourcesMap: Map<string, MediaSource>;
  articleMemberMap: Map<string, { member: DprdMember }[]>;
  canWrite: boolean;
  loading: boolean;
  onChanged?: () => void | Promise<void>;
}

const DEFAULT_SOURCE = "Humas Sekretariat DPRD Kuningan";
const PAGE_SIZE = 10;

const MIN_TITLE_LENGTH = 3;
const MIN_CONTENT_LENGTH = 10;

interface EditorFormState {
  id: string | null;
  title: string;
  canonical_url: string;
  author: string;
  published_at: string;
  excerpt: string;
  content_clean: string;
  thumbnail_url: string;
  curation_status: "MANUAL_PUBLISHED";
  member_ids: string[];
  category_ids: Array<string | number>;
  categoriesDirty: boolean;
}

interface DeleteConfirmState {
  articleId: string;
  articleTitle: string;
  thumbnailUrl: string | null;
}

function toDateTimeLocal(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createEmptyForm(): EditorFormState {
  return {
    id: null,
    title: "",
    canonical_url: "",
    author: "",
    published_at: toDateTimeLocal(),
    excerpt: "",
    content_clean: "",
    thumbnail_url: "",
    curation_status: "MANUAL_PUBLISHED",
    member_ids: [],
    category_ids: [],
    categoriesDirty: false,
  };
}

function formatMemberName(m: DprdMember): string {
  const gelar = String(m.gelar ?? "").trim();
  if (!gelar || gelar === "-") return m.full_name;
  return `${m.full_name} (${gelar})`;
}

function getStatusBadge(status?: string | null) {
  switch (String(status ?? "").toUpperCase()) {
    case "MANUAL_PUBLISHED":
      return {
        label: "Published",
        cls: "border-[rgba(16,185,129,0.3)] bg-[rgba(16,185,129,0.1)] text-[#10b981]",
      };
    case "PENDING_REVIEW":
      return {
        label: "Menunggu Review",
        cls: "border-[rgba(245,158,11,0.35)] bg-[rgba(245,158,11,0.12)] text-[#f59e0b]",
      };
    case "DISCARDED":
      return {
        label: "Discarded",
        cls: "border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.1)] text-[var(--y-danger)]",
      };
    default:
      return {
        label: String(status ?? "Manual"),
        cls: "border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[var(--y-text-dim)]",
      };
  }
}

export function ManualArticlesTab({
  articles,
  members,
  sourcesMap,
  articleMemberMap,
  canWrite,
  loading,
  onChanged,
}: ManualArticlesTabProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<DprdCategory[]>([]);
  const [memberQuery, setMemberQuery] = useState("");

  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<EditorFormState>(createEmptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // ⭐ Delete confirmation — hanya hard delete
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(
    null,
  );
  const [hardDeleteAck, setHardDeleteAck] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listDprdCategories().then((rows) => {
      if (active) setCategories(rows);
    });
    return () => {
      active = false;
    };
  }, []);

  const manualArticles = useMemo(() => {
    return articles
      .filter((a) => isManualCurationStatus(a.curation_status))
      .sort((a, b) => {
        const ta = a.published_at ? new Date(a.published_at).getTime() : 0;
        const tb = b.published_at ? new Date(b.published_at).getTime() : 0;
        return tb - ta;
      });
  }, [articles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return manualArticles.filter((a) => {
      if (
        statusFilter !== "ALL" &&
        String(a.curation_status ?? "") !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${a.title ?? ""} ${a.excerpt ?? ""} ${a.summary ?? ""} ${a.author ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [manualArticles, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      `${m.full_name} ${m.gelar ?? ""} ${m.fraksi ?? ""} ${m.komisi ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [members, memberQuery]);

  const openCreate = useCallback(() => {
    setError(null);
    setFeedback(null);
    setMemberQuery("");
    setForm(createEmptyForm());
    setEditorOpen(true);
  }, []);

  const openEdit = useCallback(
    (article: NewsArticleRow) => {
      setError(null);
      setFeedback(null);
      setMemberQuery("");
      const artId = String(article.id);
      const linkedMembers = (articleMemberMap.get(artId) ?? []).map((entry) =>
        String(entry.member.id),
      );

      const rawThumb = article.thumbnail_url ?? "";
      const safeThumb = isUsableImageUrl(rawThumb) ? rawThumb : "";

      setForm({
        id: artId,
        title: article.title ?? "",
        canonical_url: article.canonical_url ?? "",
        author: article.author ?? "",
        published_at: toDateTimeLocal(article.published_at),
        excerpt: article.excerpt ?? article.summary ?? "",
        content_clean: article.content_clean ?? article.content ?? "",
        thumbnail_url: safeThumb,
        curation_status: "MANUAL_PUBLISHED",
        member_ids: linkedMembers,
        category_ids: [],
        categoriesDirty: false,
      });
      setEditorOpen(true);
    },
    [articleMemberMap],
  );

  const handleUploadThumbnail = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setError(null);
    setFeedback(null);
    try {
      const uploaded = await uploadNewsImage(file);

      if (process.env.NODE_ENV !== "production") {
        console.log("[handleUploadThumbnail] uploaded:", uploaded);
      }

      if (!uploaded?.url || !isUsableImageUrl(uploaded.url)) {
        throw new Error(
          `URL thumbnail tidak valid dari server: "${uploaded?.url ?? "(kosong)"}"`,
        );
      }

      setForm((prev) => {
        const next = { ...prev, thumbnail_url: uploaded.url };
        if (process.env.NODE_ENV !== "production") {
          console.log("[handleUploadThumbnail] form updated:", {
            prev_url: prev.thumbnail_url,
            new_url: next.thumbnail_url,
            url_length: next.thumbnail_url.length,
          });
        }
        return next;
      });

      setFeedback("Thumbnail berhasil diunggah.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Upload thumbnail gagal.",
      );
    } finally {
      setUploading(false);
    }
  };

  const toggleMember = (id: string) => {
    setForm((prev) => ({
      ...prev,
      member_ids: prev.member_ids.includes(id)
        ? prev.member_ids.filter((x) => x !== id)
        : [...prev.member_ids, id],
    }));
  };

  const toggleCategory = (catId: string | number) => {
    setForm((prev) => ({
      ...prev,
      categoriesDirty: true,
      category_ids: prev.category_ids.includes(catId)
        ? prev.category_ids.filter((x) => x !== catId)
        : [...prev.category_ids, catId],
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    const content = form.content_clean.trim();

    if (!title) {
      setError("Judul artikel wajib diisi.");
      return;
    }
    if (title.length < MIN_TITLE_LENGTH) {
      setError(
        `Judul terlalu pendek (min ${MIN_TITLE_LENGTH} karakter, saat ini ${title.length}).`,
      );
      return;
    }
    if (!content) {
      setError("Isi artikel wajib diisi.");
      return;
    }
    if (content.length < MIN_CONTENT_LENGTH) {
      setError(
        `Isi artikel terlalu pendek (min ${MIN_CONTENT_LENGTH} karakter, saat ini ${content.length}).`,
      );
      return;
    }

    const thumbRaw = form.thumbnail_url.trim();
    if (thumbRaw && !isUsableImageUrl(thumbRaw)) {
      setError(
        "URL thumbnail tidak valid (mengandung placeholder [redacted] atau bukan http/https). " +
          "Upload ulang thumbnail atau kosongkan field.",
      );
      return;
    }

    setSaving(true);
    setError(null);
    setFeedback(null);

    const parsedDate = form.published_at
      ? new Date(form.published_at)
      : new Date();
    const publishedIso = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    const basePayload: ManualArticleWritePayload = {
      title,
      canonical_url: form.canonical_url.trim() || null,
      author: form.author.trim() || null,
      published_at: publishedIso,
      excerpt: form.excerpt.trim() || content.slice(0, 260),
      content_clean: content,
      thumbnail_url: thumbRaw || null,
      curation_status: "MANUAL_PUBLISHED",
      member_ids: form.member_ids,
    };

    if (process.env.NODE_ENV !== "production") {
      console.log("[handleSubmit] basePayload:", {
        title: basePayload.title,
        has_thumbnail: Boolean(basePayload.thumbnail_url),
        thumbnail_url: basePayload.thumbnail_url,
        member_count: (basePayload.member_ids ?? []).length,
        category_count: form.category_ids.length,
      });
    }

    try {
      if (form.id) {
        const updatePayload: Partial<ManualArticleWritePayload> = {
          title: basePayload.title,
          author: basePayload.author,
          published_at: basePayload.published_at,
          excerpt: basePayload.excerpt,
          content_clean: basePayload.content_clean,
          thumbnail_url: basePayload.thumbnail_url,
          curation_status: basePayload.curation_status,
          member_ids: basePayload.member_ids,
        };
        if (form.categoriesDirty) {
          updatePayload.category_ids = form.category_ids;
        }
        await updateUnifiedManualArticle(form.id, updatePayload);
        setFeedback("Artikel manual berhasil diperbarui.");
      } else {
        const createPayload: ManualArticleWritePayload = {
          ...basePayload,
          category_ids: form.category_ids,
        };
        await createUnifiedManualArticle(createPayload);
        setFeedback("Artikel manual berhasil disimpan.");
      }
      setEditorOpen(false);
      await onChanged?.();
    } catch (cause) {
      let message = "Gagal menyimpan artikel.";
      if (cause instanceof Error) {
        message = cause.message;
      }
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  // ⭐ Open delete confirmation — hanya hard delete
  const openDeleteConfirm = (article: NewsArticleRow) => {
    setDeleteConfirm({
      articleId: String(article.id),
      articleTitle: article.title ?? "(tanpa judul)",
      thumbnailUrl: article.thumbnail_url ?? null,
    });
    setHardDeleteAck(false);
  };

  const closeDeleteConfirm = () => {
    if (deletingId) return;
    setDeleteConfirm(null);
    setHardDeleteAck(false);
  };

  // ⭐ Execute hard delete — selalu `hard: true`
  const executeDelete = async () => {
    if (!deleteConfirm) return;

    if (!hardDeleteAck) {
      setError("Centang konfirmasi terlebih dahulu untuk menghapus permanen.");
      return;
    }

    const articleId = deleteConfirm.articleId;

    setDeletingId(articleId);
    setError(null);
    setFeedback(null);

    try {
      const result = await deleteManualArticle(articleId, { hard: true });

      const thumbStatus = result.thumbnail_deleted
        ? "gambar thumbnail"
        : "artikel";
      setFeedback(
        `Artikel dan ${thumbStatus} berhasil dihapus permanen.` +
          (!result.thumbnail_deleted
            ? " (Gambar thumbnail tidak dapat dihapus otomatis.)"
            : ""),
      );

      setDeleteConfirm(null);
      setHardDeleteAck(false);
      await onChanged?.();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Gagal menghapus artikel.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const previewThumb = buildNewsImageUrl(form.thumbnail_url);

  return (
    <div className="space-y-4">
      {!canWrite && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--y-border)] bg-[var(--y-bg-elev)] p-3 text-[12px] text-[var(--y-text-dim)]">
          <Info size={16} className="mt-0.5 shrink-0 text-[var(--y-primary)]" />
          <div>
            Mode baca aktif. Masuk sebagai <strong>owner</strong> atau{" "}
            <strong>super admin</strong> untuk menulis, mengubah, atau
            menghapus artikel manual.
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="y-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--y-border)] p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--y-text-mute)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari judul, ringkasan, atau penulis artikel manual..."
              className="h-9 w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] pl-9 pr-3 text-[13px] text-[var(--y-text)] outline-none placeholder:text-[var(--y-text-mute)] focus:border-[var(--y-primary)]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[13px] text-[var(--y-text)] outline-none focus:border-[var(--y-primary)]"
          >
            <option value="ALL">Semua Status ({manualArticles.length})</option>
            <option value="MANUAL_PUBLISHED">Published</option>
            <option value="PENDING_REVIEW">Menunggu Review</option>
            <option value="DISCARDED">Discarded</option>
          </select>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--y-primary)] px-3.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            <Plus size={15} />
            Tulis Artikel Manual
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] px-3.5 py-2.5 text-[12px] text-[var(--y-danger)]">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-[rgba(16,185,129,0.35)] bg-[rgba(16,185,129,0.08)] px-3.5 py-2.5 text-[12px] text-[#10b981]">
          {feedback}
        </div>
      )}

      {/* List */}
      {loading && manualArticles.length === 0 ? (
        <div className="y-glass flex items-center justify-center rounded-2xl border border-[var(--y-border)] py-12 text-[13px] text-[var(--y-text-dim)]">
          <Loader2 size={16} className="mr-2 animate-spin" />
          Memuat artikel manual…
        </div>
      ) : pageItems.length === 0 ? (
        <div className="y-glass rounded-2xl border border-dashed border-[var(--y-border)] py-12 text-center text-[13px] text-[var(--y-text-mute)]">
          Belum ada artikel manual yang sesuai dengan filter.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {pageItems.map((article) => {
            const artId = String(article.id);
            const thumb = resolveArticleThumbnail(article);
            const badge = getStatusBadge(article.curation_status);
            const srcName =
              article.source_id != null
                ? sourcesMap.get(String(article.source_id))?.name
                : null;
            const linked = articleMemberMap.get(artId) ?? [];
            const isDeleting = deletingId === artId;

            return (
              <div
                key={artId}
                className="y-glass flex flex-col justify-between rounded-2xl border border-[var(--y-border)] p-4"
              >
                <div className="flex gap-3">
                  <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--y-border)] bg-[var(--y-bg-elev-2)]">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={article.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        onError={(e) => {
                          const el = e.currentTarget;
                          el.style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[var(--y-text-mute)]">
                        <ImageIcon size={18} />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="truncate text-[11px] text-[var(--y-text-mute)]">
                        {formatDateWib(article.published_at)}
                      </span>
                    </div>

                    <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-[var(--y-text)]">
                      {article.title}
                    </h3>

                    {(article.excerpt || article.summary) && (
                      <p className="line-clamp-2 text-[11px] text-[var(--y-text-dim)]">
                        {article.excerpt ?? article.summary}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--y-text-mute)]">
                      <span>{srcName ?? DEFAULT_SOURCE}</span>
                      {article.author && <span>• {article.author}</span>}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--y-border)] pt-2.5">
                  <div className="flex flex-wrap gap-1">
                    {linked.slice(0, 2).map((entry) => (
                      <span
                        key={`${artId}-${entry.member.id}`}
                        className="rounded-md border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-1.5 py-0.5 text-[10px] text-[var(--y-text-dim)]"
                      >
                        {entry.member.full_name}
                      </span>
                    ))}
                    {linked.length > 2 && (
                      <span className="rounded-md bg-[var(--y-bg-elev-2)] px-1.5 py-0.5 text-[10px] text-[var(--y-text-mute)]">
                        +{linked.length - 2}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {article.canonical_url && (
                      <a
                        href={article.canonical_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg p-1.5 text-[var(--y-text-dim)] hover:bg-[var(--y-bg-elev-2)] hover:text-[var(--y-text)]"
                        title="Buka tautan artikel"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}

                    {canWrite && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(article)}
                          className="rounded-lg p-1.5 text-[var(--y-text-dim)] hover:bg-[var(--y-bg-elev-2)] hover:text-[var(--y-text)]"
                          title="Edit artikel"
                          disabled={isDeleting}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteConfirm(article)}
                          className="rounded-lg p-1.5 text-[var(--y-danger)] hover:bg-[rgba(239,68,68,0.1)]"
                          title="Hapus permanen"
                          disabled={isDeleting}
                        >
                          {isDeleting ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[12px] text-[var(--y-text-dim)]">
          <span>
            Halaman {safePage} dari {totalPages} ({filtered.length} artikel)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 py-1.5 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev)] px-3 py-1.5 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {/* ⭐ Delete Confirmation Modal — HARD DELETE ONLY */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--y-border)] bg-[var(--y-bg-elev)] p-5 shadow-2xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[rgba(239,68,68,0.12)]">
                <AlertTriangle
                  size={20}
                  className="text-[var(--y-danger)]"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-[var(--y-text)]">
                  Hapus Artikel Manual
                </h2>
                <p className="mt-1 line-clamp-2 break-words text-[12px] text-[var(--y-text-dim)]">
                  {deleteConfirm.articleTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDeleteConfirm}
                disabled={Boolean(deletingId)}
                className="rounded-lg p-1 text-[var(--y-text-dim)] hover:bg-[var(--y-bg-elev-2)] hover:text-[var(--y-text)] disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>

            {/* Hard Delete option */}
            <div className="mb-4 rounded-xl border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)] p-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded-full bg-[rgba(239,68,68,0.15)] px-2 py-0.5 text-[10px] font-semibold text-[var(--y-danger)]">
                  PERMANEN
                </span>
              </div>
              <h3 className="mb-1 text-[13px] font-semibold text-[var(--y-danger)]">
                Hapus Permanen — Tidak dapat dikembalikan
              </h3>
              <p className="mb-2 text-[11px] text-[var(--y-text-dim)]">
                Artikel, relasi (member, kategori, komisi, dll), cluster, dan
                <strong> file gambar thumbnail</strong> akan dihapus permanen
                dari database & storage.
              </p>
              {deleteConfirm.thumbnailUrl && (
                <p className="mb-3 text-[11px] text-[var(--y-text-mute)]">
                  File thumbnail yang akan dihapus:
                  <code className="ml-1 rounded bg-[var(--y-bg-elev)] px-1 py-0.5 text-[10px]">
                    {deleteConfirm.thumbnailUrl.split("/").pop()}
                  </code>
                </p>
              )}
              <label className="mb-3 flex cursor-pointer items-start gap-2 text-[11px] text-[var(--y-text-dim)]">
                <input
                  type="checkbox"
                  checked={hardDeleteAck}
                  onChange={(e) => setHardDeleteAck(e.target.checked)}
                  disabled={Boolean(deletingId)}
                  className="mt-0.5"
                />
                <span>
                  Saya paham artikel, relasi, dan gambar thumbnail akan
                  dihapus permanen dan tidak dapat dikembalikan.
                </span>
              </label>
              <button
                type="button"
                onClick={() => void executeDelete()}
                disabled={Boolean(deletingId) || !hardDeleteAck}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--y-danger)] px-3 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {deletingId ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <AlertTriangle size={14} />
                )}
                Hapus Permanen
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeDeleteConfirm}
                disabled={Boolean(deletingId)}
                className="h-9 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-4 text-[13px] font-medium text-[var(--y-text-dim)] hover:text-[var(--y-text)] disabled:opacity-40"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Editor */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--y-border)] bg-[var(--y-bg-elev)] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--y-text)]">
                {form.id ? "Edit Artikel Manual" : "Tulis Artikel Manual Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1 text-[var(--y-text-dim)] hover:bg-[var(--y-bg-elev-2)] hover:text-[var(--y-text)]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                  Judul Artikel * (min {MIN_TITLE_LENGTH} karakter)
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, title: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[13px] text-[var(--y-text)] outline-none focus:border-[var(--y-primary)]"
                />
                {form.title.trim().length > 0 &&
                  form.title.trim().length < MIN_TITLE_LENGTH && (
                    <p className="mt-1 text-[10px] text-[var(--y-danger)]">
                      Judul terlalu pendek ({form.title.trim().length}/
                      {MIN_TITLE_LENGTH} min).
                    </p>
                  )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                    Status
                  </label>
                  <div className="flex h-10 items-center rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[12px] text-[var(--y-text-dim)]">
                    MANUAL_PUBLISHED (Tayang)
                  </div>
                  <p className="mt-1 text-[10px] text-[var(--y-text-mute)]">
                    Artikel langsung tayang. Untuk menjadwalkan, atur tanggal
                    publikasi di masa depan.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                    Tanggal Publikasi
                  </label>
                  <input
                    type="datetime-local"
                    value={form.published_at}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, published_at: e.target.value }))
                    }
                    className="h-10 w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[13px] text-[var(--y-text)] outline-none focus:border-[var(--y-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                  Penulis
                </label>
                <input
                  value={form.author}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, author: e.target.value }))
                  }
                  placeholder="Nama penulis (opsional — kosongkan untuk anonim)"
                  className="h-10 w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[13px] text-[var(--y-text)] outline-none placeholder:text-[var(--y-text-mute)] focus:border-[var(--y-primary)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                  URL Kanonis (opsional — jika kosong dibuat otomatis backend)
                </label>
                <input
                  type="url"
                  value={form.canonical_url}
                  disabled={Boolean(form.id)}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, canonical_url: e.target.value }))
                  }
                  placeholder="https://dprd.kuningankab.go.id/..."
                  className="h-10 w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[13px] text-[var(--y-text)] outline-none placeholder:text-[var(--y-text-mute)] focus:border-[var(--y-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                />
                {form.id && (
                  <p className="mt-1 text-[10px] text-[var(--y-text-mute)]">
                    URL kanonis tidak dapat diubah setelah artikel dibuat.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                  Thumbnail
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={form.thumbnail_url}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, thumbnail_url: e.target.value }))
                    }
                    placeholder="https://.../storage/v1/object/public/news-thumbnails/..."
                    className="h-10 min-w-[220px] flex-1 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[13px] text-[var(--y-text)] outline-none placeholder:text-[var(--y-text-mute)] focus:border-[var(--y-primary)]"
                  />
                  <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-3 text-[12px] font-semibold text-[var(--y-text)] transition-colors hover:border-[var(--y-primary)]">
                    {uploading ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Upload size={14} />
                    )}
                    Upload
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => void handleUploadThumbnail(e)}
                    />
                  </label>
                </div>
                {previewThumb && (
                  <img
                    src={previewThumb}
                    alt="Pratinjau thumbnail"
                    className="h-32 w-56 rounded-xl border border-[var(--y-border)] object-cover"
                    onError={(e) => {
                      const el = e.currentTarget;
                      el.style.display = "none";
                    }}
                  />
                )}
                <p className="text-[10px] text-[var(--y-text-mute)]">
                  Gambar akan otomatis dikompres (resize max 1200×675, konversi
                  ke WebP ~60–80% lebih kecil) saat diunggah.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                  Ringkasan / Excerpt
                </label>
                <textarea
                  rows={2}
                  value={form.excerpt}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, excerpt: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] p-3 text-[13px] text-[var(--y-text)] outline-none focus:border-[var(--y-primary)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                  Isi Artikel * (min {MIN_CONTENT_LENGTH} karakter)
                </label>
                <textarea
                  required
                  rows={6}
                  value={form.content_clean}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, content_clean: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] p-3 text-[13px] text-[var(--y-text)] outline-none focus:border-[var(--y-primary)]"
                />
                <div className="mt-1 flex items-center justify-between">
                  <p className="text-[10px] text-[var(--y-text-mute)]">
                    Tag HTML dasar (p, strong, em, ul, ol, a, img, h2-h4) akan
                    di-sanitize otomatis oleh backend.
                  </p>
                  <span
                    className={`text-[10px] font-mono ${
                      form.content_clean.trim().length < MIN_CONTENT_LENGTH
                        ? "text-[var(--y-danger)]"
                        : "text-[var(--y-text-mute)]"
                    }`}
                  >
                    {form.content_clean.trim().length}/{MIN_CONTENT_LENGTH}
                  </span>
                </div>
                {form.content_clean.trim().length > 0 &&
                  form.content_clean.trim().length < MIN_CONTENT_LENGTH && (
                    <p className="mt-1 text-[10px] text-[var(--y-danger)]">
                      Isi artikel terlalu pendek (
                      {form.content_clean.trim().length}/{MIN_CONTENT_LENGTH}{" "}
                      min).
                    </p>
                  )}
              </div>

              {members.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                      Tautkan Anggota DPRD ({form.member_ids.length} dipilih)
                    </label>
                    <input
                      type="search"
                      value={memberQuery}
                      onChange={(e) => setMemberQuery(e.target.value)}
                      placeholder="Filter anggota..."
                      className="h-7 rounded-md border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-2 text-[11px] text-[var(--y-text)] outline-none focus:border-[var(--y-primary)]"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)]/50 p-2">
                    <div className="grid gap-1 sm:grid-cols-2">
                      {filteredMembers.map((m) => {
                        const mid = String(m.id);
                        return (
                          <label
                            key={mid}
                            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-[12px] text-[var(--y-text-dim)] hover:bg-[var(--y-bg-elev-2)] hover:text-[var(--y-text)]"
                          >
                            <input
                              type="checkbox"
                              checked={form.member_ids.includes(mid)}
                              onChange={() => toggleMember(mid)}
                            />
                            <span className="truncate">
                              {formatMemberName(m)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {categories.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-[var(--y-text-mute)]">
                    Kategori{" "}
                    {form.id && !form.categoriesDirty && (
                      <span className="font-normal normal-case">
                        (kosongkan bila tidak ingin mengubah kategori yang ada)
                      </span>
                    )}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {categories.map((cat) => {
                      const active = form.category_ids.includes(cat.id);
                      return (
                        <button
                          key={String(cat.id)}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-[var(--y-primary)] bg-[var(--y-primary)] text-white"
                              : "border-[var(--y-border)] bg-[var(--y-bg-elev-2)] text-[var(--y-text-dim)] hover:text-[var(--y-text)]"
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--y-border)] pt-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="h-9 rounded-lg border border-[var(--y-border)] bg-[var(--y-bg-elev-2)] px-4 text-[13px] font-medium text-[var(--y-text-dim)] hover:text-[var(--y-text)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    uploading ||
                    form.title.trim().length < MIN_TITLE_LENGTH ||
                    form.content_clean.trim().length < MIN_CONTENT_LENGTH
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--y-primary)] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  {form.id ? "Simpan Perubahan" : "Simpan Artikel"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}