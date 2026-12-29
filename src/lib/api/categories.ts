// src/lib/api/categories.ts
import { api } from "./client";

export interface ApiCategory {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  keywords: string[];
  is_builtin?: boolean;
  created_at?: string;
}

export interface CategoriesListResponse {
  default: ApiCategory[];
  custom: ApiCategory[];
}

export async function listCategories(): Promise<CategoriesListResponse> {
  const { data } = await api.get<CategoriesListResponse>("/categories/");
  return data;
}

export async function createCategory(payload: {
  name: string;
  icon: string;
  keywords: string[];
}): Promise<ApiCategory> {
  const { data } = await api.post<ApiCategory>("/categories/", payload);
  return data;
}

export async function updateCategory(
  id: string,
  payload: Partial<Pick<ApiCategory, "name" | "icon" | "keywords">>,
): Promise<ApiCategory> {
  const { data } = await api.patch<ApiCategory>(
    `/categories/${encodeURIComponent(id)}`,
    payload,
  );
  return data;
}

export async function deleteCategory(
  id: string,
): Promise<{ message: string }> {
  const { data } = await api.delete<{ message: string }>(
    `/categories/${encodeURIComponent(id)}`,
  );
  return data;
}