// src/lib/api/folders.ts
import { api } from "./client";

export interface FolderItem {
  id: string;
  user_id: string;
  parent_id: string | null;
  name: string;
  created_at: string;
  file_count: number;
}

export interface BreadcrumbItem {
  id: string;
  name: string;
}

export interface CreateFolderPayload {
  name: string;
  parent_id?: string | null;
}

export interface FolderFilesResponse {
  folder: FolderItem;
  breadcrumb: BreadcrumbItem[];
  files: any[];
}

export interface GetFolderResponse {
  folder: FolderItem;
  breadcrumb: BreadcrumbItem[];
}

export interface CreateFolderResponse {
  message: string;
  folder: FolderItem;
}

export interface RenameFolderResponse {
  message: string;
  folder: FolderItem;
}

export interface DeleteFolderResponse {
  message: string;
}

export async function listFolders(
  parentId?: string | null,
): Promise<FolderItem[]> {
  const { data } = await api.get<FolderItem[]>("/folders/", {
    params: parentId ? { parent_id: parentId } : {},
  });
  return data;
}

export async function getFolder(
  folderId: string,
): Promise<GetFolderResponse> {
  const { data } = await api.get<GetFolderResponse>(
    `/folders/${encodeURIComponent(folderId)}`,
  );
  return data;
}

export async function createFolder(
  payload: CreateFolderPayload,
): Promise<CreateFolderResponse> {
  const { data } = await api.post<CreateFolderResponse>("/folders/", payload);
  return data;
}

export async function renameFolder(
  folderId: string,
  name: string,
): Promise<RenameFolderResponse> {
  const { data } = await api.patch<RenameFolderResponse>(
    `/folders/${encodeURIComponent(folderId)}`,
    { name },
  );
  return data;
}

export async function deleteFolder(
  folderId: string,
): Promise<DeleteFolderResponse> {
  const { data } = await api.delete<DeleteFolderResponse>(
    `/folders/${encodeURIComponent(folderId)}`,
  );
  return data;
}

export async function listFilesInFolder(
  folderId: string,
): Promise<FolderFilesResponse> {
  const { data } = await api.get<FolderFilesResponse>(
    `/files/in-folder/${encodeURIComponent(folderId)}`,
  );
  return data;
}