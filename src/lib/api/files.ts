// src/lib/api/files.ts
import { api, getApiUrl } from "./client";

// =====================================================
// TYPES
// =====================================================
export interface ApiFile {
  id: string;
  name: string;
  mime_type: string | null;
  size: number;
  folder_id: string | null;
  folder_name: string | null;
  drive_account_id: string;
  remote_file_id: string;
  monthly_folder_id: string | null;
  category: string | null;
  category_confidence: number;
  file_type: string | null;
  year: number;
  month: number;
  day: number;
  is_public: boolean;
  share_token: string | null;
  share_expires_at: string | null;
  share_views: number;
  created_at: string;
  updated_at: string;
  google_doc_id?: string | null;
}

/**
 * Parameter list files.
 *
 * `[key: string]: unknown` — index signature wajib agar interface
 * assignable ke `RequestOpts.params: Record<string, unknown>`.
 */
export interface FileListParams {
  folder_id?: string;
  category?: string;
  search?: string;
  year?: number;
  month?: number;
  day?: number;
  date_from?: string;
  date_to?: string;
  file_type?: string;
  sort_by?: "created_at" | "name" | "size" | "year" | "month";
  sort_order?: "asc" | "desc";
  [key: string]: unknown;
}

export interface StatsResponse {
  total_files: number;
  total_size: number;
  by_category: Record<string, number>;
  by_month: Record<string, number>;
  by_year: Record<string, number>;
  by_day: Record<string, number>;
  by_type: Record<string, number>;
}

export interface CategoryStatsResponse {
  categories: string[];
  counts: Record<string, number>;
}

export interface MonthlyFolder {
  id: string;
  folder_name: string;
  remote_folder_id: string;
  year: number;
  month: number;
  drive_account_id: string;
  drive_accounts?: { google_email: string };
}

export interface UploadResponse {
  message: string;
  file: ApiFile;
  stored_in: string;
  monthly_folder: string;
  category: string | null;
  file_type: string | null;
  folder_id?: string | null;
}

export interface FolderFilesResponse {
  folder: {
    id: string;
    user_id: string;
    parent_id: string | null;
    name: string;
    created_at: string;
  };
  breadcrumb: { id: string; name: string }[];
  files: ApiFile[];
}

export interface BulkDeleteResponse {
  message: string;
  deleted: number;
  failed: { id: string; error: string }[];
}

export interface BulkCategoryResponse {
  message: string;
  updated: number;
}

export interface ReclassifyResponse {
  message: string;
  category: string;
  confidence: number;
  file: ApiFile;
}

export interface UpdateCategoryResponse {
  message: string;
  file: ApiFile;
}

// =====================================================
// LIST
// =====================================================
export async function listFiles(
  params: FileListParams = {},
): Promise<ApiFile[]> {
  const { data } = await api.get<ApiFile[]>("/files/", { params });
  return data;
}

// =====================================================
// STATS
// =====================================================
export async function getStats(year?: number): Promise<StatsResponse> {
  const { data } = await api.get<StatsResponse>("/files/stats", {
    params: year ? { year } : {},
  });
  return data;
}

export async function getCategoryStats(): Promise<CategoryStatsResponse> {
  const { data } = await api.get<CategoryStatsResponse>("/files/categories");
  return data;
}

// =====================================================
// MONTHLY FOLDERS
// =====================================================
export async function listMonthlyFolders(): Promise<MonthlyFolder[]> {
  const { data } = await api.get<MonthlyFolder[]>("/files/monthly-folders");
  return data;
}

// =====================================================
// UPLOAD
// =====================================================
export async function uploadFile(
  file: File,
  folderId?: string | null,
  onProgress?: (pct: number) => void,
): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  if (folderId) form.append("folder_id", folderId);

  const { data } = await api.post<UploadResponse>("/files/upload", form, {
    timeout: 10 * 60 * 1000, // 10 menit untuk file besar
    onUploadProgress: (e) => {
      if (onProgress && e.total > 0) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    },
  });
  return data;
}

// =====================================================
// DELETE
// =====================================================
export async function deleteFile(fileId: string): Promise<void> {
  await api.delete<void>(`/files/${encodeURIComponent(fileId)}`);
}

export async function bulkDelete(
  fileIds: string[],
): Promise<BulkDeleteResponse> {
  const { data } = await api.post<BulkDeleteResponse>(
    "/files/bulk-delete",
    { file_ids: fileIds },
  );
  return data;
}

// =====================================================
// UPDATE CATEGORY
// =====================================================
export async function updateCategory(
  fileId: string,
  category: string,
): Promise<UpdateCategoryResponse> {
  const { data } = await api.patch<UpdateCategoryResponse>(
    `/files/${encodeURIComponent(fileId)}/category`,
    { category },
  );
  return data;
}

export async function bulkUpdateCategory(
  fileIds: string[],
  category: string,
): Promise<BulkCategoryResponse> {
  const { data } = await api.post<BulkCategoryResponse>(
    "/files/bulk-category",
    { file_ids: fileIds, category },
  );
  return data;
}

export async function reclassify(
  fileId: string,
): Promise<ReclassifyResponse> {
  const { data } = await api.post<ReclassifyResponse>(
    `/files/${encodeURIComponent(fileId)}/reclassify`,
  );
  return data;
}

// =====================================================
// BLOB
// =====================================================
export async function fetchFileBlob(
  fileId: string,
  mode: "preview" | "download" = "preview",
): Promise<Blob> {
  const { data } = await api.get<Blob>(
    `/files/${encodeURIComponent(fileId)}/${mode}`,
    {
      responseType: "blob",
      timeout: mode === "download" ? 5 * 60 * 1000 : 2 * 60 * 1000,
    },
  );
  return data;
}

// =====================================================
// URL HELPERS
// =====================================================
export function getFilePreviewUrl(fileId: string): string {
  return getApiUrl(`/files/${encodeURIComponent(fileId)}/preview`);
}

export function getFileDownloadUrl(fileId: string): string {
  return getApiUrl(`/files/${encodeURIComponent(fileId)}/download`);
}

// =====================================================
// LIST FILES IN FOLDER
// =====================================================
export async function listFilesInFolder(
  folderId: string,
): Promise<FolderFilesResponse> {
  const { data } = await api.get<FolderFilesResponse>(
    `/files/in-folder/${encodeURIComponent(folderId)}`,
  );
  return data;
}