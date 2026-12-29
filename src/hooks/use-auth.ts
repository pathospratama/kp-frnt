// src/hooks/use-auth.ts
"use client";

import { useCallback, useEffect, useState } from "react";
import { authApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { User } from "@/lib/yudit/types";

interface AuthState {
  user: User | null;
  loading: boolean;
  error: string | null;
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    loading: true,
    error: null,
  });

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const user = await authApi.me();
      setState({ user, loading: false, error: null });
      return user;
    } catch (err) {
      const msg =
        err instanceof ApiError && err.status !== 401 ? err.message : null;
      setState({ user: null, loading: false, error: msg });
      return null;
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login({ email, password });
      setState({ user: res.user, loading: false, error: null });
      return res.user;
    },
    [],
  );

  const register = useCallback(
    async (email: string, username: string, password: string) => {
      const res = await authApi.register({ email, username, password });
      setState({ user: res.user, loading: false, error: null });
      return res.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await authApi.logout();
    setState({ user: null, loading: false, error: null });
  }, []);

  return { ...state, refresh, login, register, logout };
}