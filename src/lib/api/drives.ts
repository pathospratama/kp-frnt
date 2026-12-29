// src/lib/api/drives.ts
import { api } from "./client";

export interface ApiDrive {
  id: string;
  google_email: string;
  is_active: boolean;
  quota_total: number;
  quota_used: number;
  created_at: string;
  slot_index?: number;
  quota_updated_at?: string;
}

export interface PoolSummary {
  total: number;
  used: number;
  free: number;
  accounts: number;
}

export interface RefreshQuotaResponse {
  message: string;
  updated: number;
}

export interface DisconnectDriveResponse {
  message: string;
}

export async function listDrives(): Promise<ApiDrive[]> {
  const { data } = await api.get<ApiDrive[]>("/drives/");
  return data;
}

export async function getPoolSummary(): Promise<PoolSummary> {
  const { data } = await api.get<PoolSummary>("/drives/pool");
  return data;
}

export async function forceRefreshQuota(): Promise<RefreshQuotaResponse> {
  const { data } = await api.post<RefreshQuotaResponse>("/drives/refresh-quota");
  return data;
}

export async function disconnectDrive(
  id: string,
  force = false,
): Promise<DisconnectDriveResponse> {
  const { data } = await api.delete<DisconnectDriveResponse>(
    `/drives/${encodeURIComponent(id)}`,
    { params: force ? { force: true } : {} },
  );
  return data;
}