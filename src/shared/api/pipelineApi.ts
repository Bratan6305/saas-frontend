import { apiFetch, authHeaders } from "./authApi";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type PipelineStage = {
  id: string;
  pipelineId: string;
  name: string;
  color: string | null;
  order: number;
  isFinal: boolean;
};

export type Pipeline = {
  id: string;
  tenantId: string;
  name: string;
  color: string | null;
  isDefault: boolean;
  isArchived: boolean;
  stages: PipelineStage[];
  createdAt: string;
  updatedAt: string;
};

export type PipelineContact = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  avatarUrl: string | null;
  source: string | null;
  tags: { id: string; name: string; color: string | null }[];
  pipelineId: string | null;
  stageId: string | null;
  conversation: {
    id: string;
    status: string;
    assignedToId: string | null;
    lastMessageAt: string | null;
    channel: string;
  } | null;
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

// ── Pipelines ──────────────────────────────────────────────────────────────

export const fetchPipelines = (): Promise<Pipeline[]> =>
  apiJson<Pipeline[]>(`${BASE_URL}/pipelines`, { headers: authHeaders() });

export const fetchPipeline = (id: string): Promise<Pipeline> =>
  apiJson<Pipeline>(`${BASE_URL}/pipelines/${id}`, { headers: authHeaders() });

export const createPipeline = (dto: { name: string; color?: string; isDefault?: boolean }): Promise<Pipeline> =>
  apiJson<Pipeline>(`${BASE_URL}/pipelines`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const updatePipeline = (
  id: string,
  dto: { name?: string; color?: string; isDefault?: boolean },
): Promise<Pipeline> =>
  apiJson<Pipeline>(`${BASE_URL}/pipelines/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const archivePipeline = (id: string): Promise<void> =>
  apiJson<void>(`${BASE_URL}/pipelines/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

// ── Stages ─────────────────────────────────────────────────────────────────

export const createStage = (
  pipelineId: string,
  dto: { name: string; color?: string; isFinal?: boolean },
): Promise<PipelineStage> =>
  apiJson<PipelineStage>(`${BASE_URL}/pipelines/${pipelineId}/stages`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const updateStage = (
  pipelineId: string,
  stageId: string,
  dto: { name?: string; color?: string; isFinal?: boolean },
): Promise<PipelineStage> =>
  apiJson<PipelineStage>(`${BASE_URL}/pipelines/${pipelineId}/stages/${stageId}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const deleteStage = (pipelineId: string, stageId: string): Promise<void> =>
  apiJson<void>(`${BASE_URL}/pipelines/${pipelineId}/stages/${stageId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

export const reorderStages = (pipelineId: string, orderedIds: string[]): Promise<PipelineStage[]> =>
  apiJson<PipelineStage[]>(`${BASE_URL}/pipelines/${pipelineId}/stages/reorder`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({ orderedIds }),
  });

// ── Contacts in pipeline ───────────────────────────────────────────────────

export const fetchPipelineContacts = (pipelineId: string): Promise<PipelineContact[]> =>
  apiJson<PipelineContact[]>(`${BASE_URL}/pipelines/${pipelineId}/contacts`, {
    headers: authHeaders(),
  });

export const moveContactToStage = (
  contactId: string,
  dto: { pipelineId: string | null; stageId: string | null },
): Promise<void> =>
  apiJson<void>(`${BASE_URL}/contacts/${contactId}/stage`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });
