// src/lib/api/auth.ts
import { api, ApiError } from "./client";
import type { User, UserRole } from "@/lib/yudit/types";

export type { User, UserRole };

export interface LoginInput { email: string; password: string; }
export interface RegisterInput { email: string; username: string; password: string; }
export interface AuthResponse { user: User; }

// ⭐ Tambahkan kembali tipe untuk Cek Akun
export interface AccountCheckAccount {
  username: string;
  role: UserRole;
  workspace_owner_email: string | null;
  role_display: string;
  role_permission_summary: string;
}

export interface AccountCheckResponse {
  found: boolean;
  accounts: AccountCheckAccount[];
  email_sent?: boolean;
  message: string;
}

const VALID_ROLES: ReadonlyArray<UserRole> = [
  "owner", "super_admin", "member", "admin", "user",
];

function assertRole(role: unknown): asserts role is UserRole {
  if (typeof role !== "string" || !VALID_ROLES.includes(role as UserRole)) {
    // ApiError sekarang bisa dipanggil 1 argumen karena default parameter di client.ts
    throw new ApiError(400, "Server mengembalikan role tidak valid.");
  }
}

// ⭐ FUNGSI INI KUNCINYA: Konversi data backend ke tipe User yang diharapkan useAuth
function normalizeUser(raw: Record<string, unknown>): User {
  if (raw.id == null || typeof raw.email !== "string" || typeof raw.username !== "string") {
    throw new ApiError(400, "Data user dari server tidak lengkap.");
  }
  assertRole(raw.role);
  return {
    id: String(raw.id),
    email: raw.email,
    username: raw.username,
    role: raw.role,
    owner_id: raw.owner_id == null ? null : String(raw.owner_id),
    // ⭐ FIX TS2322: pastikan selalu boolean, bukan undefined
    must_change_password: Boolean(raw.must_change_password ?? false), 
    is_active: typeof raw.is_active === "boolean" ? raw.is_active : true, 
    created_at: typeof raw.created_at === "string" ? raw.created_at : undefined,
  };
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  const { data } = await api.post<{ user: Record<string, unknown> }>("/auth/login", input);
  return { user: normalizeUser(data.user) };
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const { data } = await api.post<{ user: Record<string, unknown> }>("/auth/register", input);
  return { user: normalizeUser(data.user) };
}

export async function logout(): Promise<void> {
  try {
    await fetch("/api/proxy/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    /* idempotent */
  }
}

export async function me(): Promise<User | null> {
  try {
    const res = await fetch("/api/auth/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      authenticated: boolean;
      user?: Record<string, unknown> | null;
    };
    if (!data.authenticated || !data.user) return null;
    return normalizeUser(data.user);
  } catch {
    return null;
  }
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await api.post<void>("/auth/change-password", {
    current_password: currentPassword,
    new_password: newPassword,
  });
}

// ⭐ Kembalikan fungsi checkAccount
export async function checkAccount(email: string): Promise<AccountCheckResponse> {
  const { data } = await api.post<AccountCheckResponse>(
    "/auth/check-account",
    { email: email.trim().toLowerCase() },
  );
  return data;
}

export const authApi = { login, register, logout, me, changePassword, checkAccount } as const;