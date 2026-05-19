"use client";

import { getStoredAuth } from "./authApi";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type Template = {
  id: string;
  tenantId: string;
  name: string;
  content: string;
  variables: string[];
  category: string;
  createdAt: string;
  updatedAt: string;
};

export const ALLOWED_VARIABLES = ["name", "date", "time", "service", "resource"] as const;
export type TemplateVariable = (typeof ALLOWED_VARIABLES)[number];

function authHeaders(): Record<string, string> {
  const auth = getStoredAuth();
  return auth ? { Authorization: `Bearer ${auth.token}` } : {};
}

async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  return fetch(`${BASE}${input}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
  });
}

async function apiJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(input, init);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? "Request failed");
  }
  const body = (await res.json()) as unknown;
  if (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "data" in (body as Record<string, unknown>)
  ) {
    return (body as { data: T }).data;
  }
  return body as T;
}

export async function fetchTemplates(params?: { category?: string }): Promise<Template[]> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set("category", params.category);
  const q = qs.toString();
  const result = await apiJson<Template[]>(`/templates${q ? `?${q}` : ""}`);
  return Array.isArray(result) ? result : [];
}

export async function createTemplate(dto: {
  name: string;
  content: string;
  category?: string;
}): Promise<Template> {
  return apiJson<Template>("/templates", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateTemplate(
  id: string,
  dto: { name?: string; content?: string; category?: string },
): Promise<Template> {
  return apiJson<Template>(`/templates/${id}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
}

export async function deleteTemplate(id: string): Promise<void> {
  const res = await apiFetch(`/templates/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) throw new Error("Failed to delete template");
}

// ── Variable interpolation ────────────────────────────────────────────────
// Fills supported variables; leaves unknown ones untouched for user to edit.

export type InterpolationContext = {
  name?: string;
  date?: string;
  time?: string;
  service?: string;
  resource?: string;
};

export function interpolate(content: string, ctx: InterpolationContext): string {
  return content.replace(/\{([a-zA-Z_]+)\}/g, (match, key: string) => {
    const k = key.toLowerCase() as TemplateVariable;
    const val = ctx[k as keyof InterpolationContext];
    return val !== undefined && val !== "" ? val : match;
  });
}

// Extract unrecognised variables from template content for validation UI
export function getUnknownVariables(content: string): string[] {
  const allowed = new Set(ALLOWED_VARIABLES);
  const found: string[] = [];
  const re = /\{([a-zA-Z_]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    if (!allowed.has(m[1].toLowerCase() as TemplateVariable)) {
      found.push(m[1]);
    }
  }
  return [...new Set(found)];
}
