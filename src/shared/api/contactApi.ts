import { apiFetch, authHeaders } from "./authApi";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type ContactTag = {
  id: string;
  name: string;
  color: string | null;
};

export type Contact = {
  id: string;
  tenantId: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  avatarUrl: string | null;
  source: string | null;
  customFields: Record<string, string | number | boolean>;
  identifiers: { type: string; value: string }[];
  tags: ContactTag[];
  createdAt: string;
  updatedAt: string;
};

export type ContactNote = {
  id: string;
  contactId: string;
  authorId: string;
  authorName: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
};

const apiJson = async <T>(input: string, init?: RequestInit): Promise<T> => {
  const res = await apiFetch(input, init);
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Request failed");
  }
  const body = await res.json() as { data: T };
  return body.data;
};

// ── Contacts ──────────────────────────────────────────────────────────────

export const fetchContact = (contactId: string): Promise<Contact> =>
  apiJson<Contact>(`${BASE_URL}/contacts/${contactId}`, { headers: authHeaders() });

export const updateContact = (
  contactId: string,
  dto: {
    name?: string;
    phone?: string;
    email?: string;
    avatarUrl?: string;
    source?: string;
    customFields?: Record<string, string | number | boolean>;
  },
): Promise<Contact> =>
  apiJson<Contact>(`${BASE_URL}/contacts/${contactId}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const addContactTag = (contactId: string, tagId: string): Promise<Contact> =>
  apiJson<Contact>(`${BASE_URL}/contacts/${contactId}/tags/${tagId}`, {
    method: "POST",
    headers: authHeaders(),
  });

export const removeContactTag = (contactId: string, tagId: string): Promise<Contact> =>
  apiJson<Contact>(`${BASE_URL}/contacts/${contactId}/tags/${tagId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

// ── Contact Notes ──────────────────────────────────────────────────────────

export const fetchContactNotes = (contactId: string): Promise<ContactNote[]> =>
  apiJson<ContactNote[]>(`${BASE_URL}/contacts/${contactId}/notes`, { headers: authHeaders() });

export const addContactNote = (contactId: string, content: string): Promise<ContactNote> =>
  apiJson<ContactNote>(`${BASE_URL}/contacts/${contactId}/notes`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ content }),
  });

export const updateContactNote = (
  contactId: string,
  noteId: string,
  content: string,
): Promise<ContactNote> =>
  apiJson<ContactNote>(`${BASE_URL}/contacts/${contactId}/notes/${noteId}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({ content }),
  });

export const deleteContactNote = (contactId: string, noteId: string): Promise<void> =>
  apiJson<void>(`${BASE_URL}/contacts/${contactId}/notes/${noteId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

// ── Tags ──────────────────────────────────────────────────────────────────

export const fetchAllTags = (): Promise<ContactTag[]> =>
  apiJson<ContactTag[]>(`${BASE_URL}/tags`, { headers: authHeaders() });

export const createTag = (name: string, color?: string): Promise<ContactTag> =>
  apiJson<ContactTag>(`${BASE_URL}/tags`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ name, color }),
  });

export const updateTag = (tagId: string, dto: { name?: string; color?: string }): Promise<ContactTag> =>
  apiJson<ContactTag>(`${BASE_URL}/tags/${tagId}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const deleteTag = (tagId: string): Promise<void> =>
  apiJson<void>(`${BASE_URL}/tags/${tagId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
