// src/lib/api/transfer.ts
import { api } from "./client";

// =====================================================
// TYPES
// =====================================================
export type TransferStatus =
  | "pending"
  | "verified"
  | "executing"
  | "completed"
  | "failed"
  | "cancelled"
  | "expired";

export interface Transfer {
  id: string;
  from_owner_id: string;
  to_owner_id: string;
  status: TransferStatus;
  reason: string | null;
  code_expires_at: string;
  code_attempts: number;
  max_attempts: number;
  created_at: string;
  verified_at: string | null;
  completed_at: string | null;
  expires_at: string;
  error_message: string | null;
  from_owner_email?: string;
  from_owner_username?: string;
  to_owner_email?: string;
  to_owner_username?: string;
  snapshot_before?: Record<string, unknown>;
  snapshot_after?: Record<string, unknown>;
  execution_log?: Array<Record<string, unknown>>;
}

export interface RequestTransferResponse {
  transfer_id: string;
  status: TransferStatus;
  code_expires_at: string;
  expires_at: string;
  message: string;
  workspace_summary: Record<string, number>;
}

export interface VerifyTransferResponse {
  transfer_id: string;
  status: TransferStatus;
  message: string;
}

export interface ExecuteTransferResponse {
  transfer_id: string;
  status: TransferStatus;
  message: string;
  snapshot_after: Record<string, unknown>;
  execution_log: Array<Record<string, unknown>>;
}

export interface CancelTransferResponse {
  transfer_id: string;
  status: TransferStatus;
}

// =====================================================
// ACTIONS
// =====================================================
export async function requestTransfer(payload: {
  target_email: string;
  reason?: string;
}): Promise<RequestTransferResponse> {
  // ⭐ FIX line 48: tambah <RequestTransferResponse>
  const { data } = await api.post<RequestTransferResponse>(
    "/transfer/request",
    payload,
  );
  return data;
}

export async function verifyTransfer(payload: {
  transfer_id: string;
  code: string;
}): Promise<VerifyTransferResponse> {
  // ⭐ FIX line 60: tambah <VerifyTransferResponse>
  const { data } = await api.post<VerifyTransferResponse>(
    "/transfer/verify",
    payload,
  );
  return data;
}

export async function executeTransfer(
  transferId: string,
): Promise<ExecuteTransferResponse> {
  // ⭐ FIX line 73: tambah <ExecuteTransferResponse>
  const { data } = await api.post<ExecuteTransferResponse>(
    "/transfer/execute",
    { transfer_id: transferId },
  );
  return data;
}

export async function cancelTransfer(payload: {
  transfer_id: string;
  reason?: string;
}): Promise<CancelTransferResponse> {
  // ⭐ FIX line 81: tambah <CancelTransferResponse>
  const { data } = await api.post<CancelTransferResponse>(
    "/transfer/cancel",
    payload,
  );
  return data;
}

// =====================================================
// LIST / DETAIL
// =====================================================
export async function listTransfers(): Promise<Transfer[]> {
  // ⭐ FIX line 86: tambah <Transfer[]>
  const { data } = await api.get<Transfer[]>("/transfer/");
  return data;
}

export async function getTransferDetail(id: string): Promise<Transfer> {
  // ⭐ FIX line 91: tambah <Transfer>
  const { data } = await api.get<Transfer>(`/transfer/${id}`);
  return data;
}