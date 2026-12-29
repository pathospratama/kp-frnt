// src/lib/api/share.ts
import { api, getApiUrl } from "./client";

// =====================================================
// TYPES
// =====================================================
export interface ShareInfo {
  token: string;
  name: string;
  size: number;
  mime_type?: string;
  created_at: string;
  views: number;
  has_password: boolean;
}

export interface CreateShareInput {
  file_id: string | number;
  expires_hours: number | null;
  password: string | null;
}

export interface CreateShareResponse {
  token: string;
  url: string;
  expires_at: string | null;
}

// =====================================================
// AUTHENTICATED
// =====================================================
export async function createShare(
  input: CreateShareInput,
): Promise<CreateShareResponse> {
  const { data } = await api.post<CreateShareResponse>("/share/create", input);
  return data;
}

export async function revokeShare(tokenOrFileId: string): Promise<void> {
  await api.delete<void>(`/share/${encodeURIComponent(tokenOrFileId)}`);
}

// =====================================================
// PUBLIC (tanpa auth)
// =====================================================
export async function getShareInfo(
  token: string,
  signal?: AbortSignal,
): Promise<ShareInfo> {
  const { data } = await api.get<ShareInfo>(
    `/share/${encodeURIComponent(token)}/info`,
    { signal },
  );
  return data;
}

export function getSharePreviewUrl(token: string, password?: string): string {
  const q = password ? `?password=${encodeURIComponent(password)}` : "";
  return getApiUrl(`/share/${encodeURIComponent(token)}/preview${q}`);
}

export function getShareDownloadUrl(token: string, password?: string): string {
  const q = password ? `?password=${encodeURIComponent(password)}` : "";
  return getApiUrl(`/share/${encodeURIComponent(token)}/download${q}`);
}

// =====================================================
// LEGACY COMPAT — dipakai share-modal.tsx
// =====================================================
/**
 * URL publik halaman share (bukan endpoint API).
 * Dipakai untuk "Copy link" di ShareModal.
 *
 * - Di browser: `${origin}/share/<token>` (absolute)
 * - Di SSR: `/share/<token>` (relative)
 */
export function getShareUrl(token: string): string {
  const path = `/share/${encodeURIComponent(token)}`;
  if (typeof window !== "undefined") {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export const buildShareUrl = getShareUrl;

// =====================================================
// NAMESPACE EXPORT
// =====================================================
export const shareApi = {
  createShare,
  revokeShare,
  getShareInfo,
  getShareUrl,
  getSharePreviewUrl,
  getShareDownloadUrl,
  // Alias lama
  create: createShare,
  revoke: revokeShare,
};