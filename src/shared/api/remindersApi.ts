"use client";

import { getStoredAuth } from "./authApi";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type ReminderType = "booking_reminder" | "follow_up" | "manual";
export type ReminderTargetType = "booking" | "conversation" | "contact";
export type ReminderStatus = "pending" | "sent" | "dismissed" | "failed";

export type Reminder = {
  id: string;
  tenantId: string;
  type: ReminderType;
  targetType: ReminderTargetType;
  targetId: string | null;
  scheduledAt: string;
  status: ReminderStatus;
  note: string | null;
  payload: Record<string, unknown> | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function authHeaders(): Record<string, string> {
  const auth = getStoredAuth();
  return auth ? { Authorization: `Bearer ${auth.token}` } : {};
}

async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  return fetch(`${BASE}${input}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(init?.headers ?? {}) },
  });
}

async function apiJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(input, init);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? "Request failed");
  }
  const body = await res.json() as unknown;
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

export async function fetchReminders(params: {
  targetType?: ReminderTargetType;
  targetId?: string;
  status?: ReminderStatus;
}): Promise<Reminder[]> {
  const qs = new URLSearchParams();
  if (params.targetType) qs.set("targetType", params.targetType);
  if (params.targetId) qs.set("targetId", params.targetId);
  if (params.status) qs.set("status", params.status);
  const result = await apiJson<Reminder[]>(`/reminders?${qs.toString()}`);
  return Array.isArray(result) ? result : [];
}

export async function createReminder(dto: {
  type: ReminderType;
  targetType: ReminderTargetType;
  targetId?: string;
  scheduledAt: string;
  note?: string;
  payload?: Record<string, unknown>;
}): Promise<Reminder> {
  return apiJson<Reminder>("/reminders", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateReminder(
  id: string,
  dto: { scheduledAt?: string; status?: ReminderStatus; note?: string },
): Promise<Reminder> {
  return apiJson<Reminder>(`/reminders/${id}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
}

export async function deleteReminder(id: string): Promise<void> {
  const res = await apiFetch(`/reminders/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 204) {
    throw new Error("Failed to delete reminder");
  }
}
