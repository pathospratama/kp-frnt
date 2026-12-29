// src/lib/yudit/types.ts
/**
 * Sumber tunggal semua tipe domain.
 * Field di sini HARUS superset dari yang dipakai komponen UI.
 */

// =====================================================
// USER
// =====================================================
export type UserRole = "owner" | "super_admin" | "member" | "admin" | "user";

export interface User {
  id: string;
  email: string;
  username: string;
  name?: string;
  role: UserRole;
  owner_id: string | null;
  must_change_password: boolean;
  is_active?: boolean;
  created_at?: string;
}

// =====================================================
// DRIVE
// =====================================================
export interface DriveAccount {
  id: string;
  google_email: string;
  is_active: boolean;
  quota_total: number;
  quota_used: number;
  created_at: string;
  slot_index?: number;
  quota_updated_at?: string;
}

export interface PoolInfo {
  total: number;
  used: number;
  free: number;
  accounts: number;
}

// =====================================================
// FILE (superset untuk file-row, convert-view, dsb.)
// =====================================================
export interface FileItem {
  id: string;
  name: string;
  size: number;
  mime_type: string | null;
  category: string | null;
  folder_name: string | null;
  folder_id: string | null;
  drive_id: string | null;
  year: number | null;
  month: number | null;
  day: number | null;
  created_at: string;
  updated_at?: string;
  is_public: boolean;
  share_token: string | null;
  share_expires_at: string | null;
  share_views: number;
  google_doc_id?: string | null;
  file_type?: string | null;
  // Field permission (dipakai file-row.tsx)
  can_edit_to_me?: boolean;
  can_delete_to_me?: boolean;
  can_share_to_me?: boolean;
  can_view_to_me?: boolean;
}

// =====================================================
// FOLDER
// =====================================================
export interface FolderItem {
  id: string;
  name: string;
  parent_id: string | null;
  file_count: number;
  created_at: string;
}

export interface BreadcrumbItem {
  id: string | null;
  name: string;
}

// =====================================================
// CATEGORY
// =====================================================
export interface Category {
  id: string;
  name: string;
  icon: string;
  keywords: string[];
  is_builtin: boolean;
}

// =====================================================
// COLLABORATOR
// =====================================================
// ⭐ Termasuk "owner" karena backend /collaborators/stats bisa return owner
export type CollaboratorRole =
  | "owner"
  | "super_admin"
  | "member"
  | "editor"
  | "viewer";

export interface Collaborator {
  id: string;
  user_id: string;
  email: string;
  username: string;
  role: CollaboratorRole;
  is_active?: boolean;
  must_change_password?: boolean;
  created_at: string;
}

// =====================================================
// FILTERS
// =====================================================
export interface Filters {
  year?: number;
  month?: number;
  day?: number;
  date_from?: string;
  date_to?: string;
  file_type?: string;
  mime?: string;
  min_size?: number;
  max_size?: number;
  sort_by?: "created_at" | "name" | "size" | "year" | "month";
  sort_order?: "asc" | "desc";
}

// =====================================================
// VIEW
// =====================================================
export type ViewKey =
  | "files"
  | "monthly"
  | "stats"
  | "drives"
  | "convert"
  | "collaborators"
  | "my-tasks"
  | "profile"
  | "news"
  | "scan"
  | "transfer";

export type EditorMode = "gdoc" | "google_docs" | "preview" | "local";

// =====================================================
// DOCUMENT ASSIGNMENT
// =====================================================
export interface DocumentAssignment {
  id: string;
  file_id: string;
  assigned_to: string;
  assigned_by: string;
  status: "pending" | "in_progress" | "completed" | "rejected";
  priority?: "low" | "normal" | "high";
  note?: string | null;
  due_date?: string | null;
  created_at: string;
  updated_at?: string;
  file?: FileItem;
  // Relasi (dipakai assign-document-modal, my-tasks-view)
  assigned_to_user?: {
    id: string;
    email: string;
    username: string;
    role?: UserRole;
  };
  assigned_by_user?: {
    id: string;
    email: string;
    username: string;
  };
  // Permission & expiry
  expires_at?: string | null;
  can_edit?: boolean;
  can_delete?: boolean;
  can_share?: boolean;
  can_view?: boolean;
}

// =====================================================
// CONVERSION
// =====================================================
export type ConversionOperation =
  | "compress"
  | "merge"
  | "split"
  | "pdf_to_word"
  | "word_to_pdf"
  | "pdf_to_jpg"
  | "jpg_to_pdf"
  | "pdf_to_excel"
  | "rotate"
  | "watermark"
  | "protect"
  | "unlock"
  // Legacy/dipakai convert-view.tsx
  | "merge_pdf"
  | "split_pdf"
  | "compress_pdf"
  | "pdf_to_markdown"
  | "scan_to_pdf"
  | "ocr_pdf";

export interface ConversionOperationInfo {
  key: ConversionOperation;
  label: string;
  description: string;
  accepts: string[];
  produces: string;
  multi_file: boolean;
}

export type ConversionJobStatus =
  | "pending"
  | "processing"
  | "done"
  | "failed"
  | "success";

export interface ConversionJob {
  id: string;
  operation: ConversionOperation;
  status: ConversionJobStatus;
  file_ids: string[];
  result_file_id: string | null;
  error: string | null;
  created_at: string;
  completed_at: string | null;
  // Field tambahan (dipakai convert-view.tsx)
  source_file_id?: string;
  error_message?: string | null;
  result_file?: FileItem | null;
}

export interface ConversionResult {
  job_id: string;
  result_file: FileItem;
}