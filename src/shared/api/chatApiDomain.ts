import { apiFetch, authHeaders } from "./authApi";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const unwrapData = (value: unknown): unknown =>
  isRecord(value) && "data" in value ? value.data : value;

const asString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

export type ConversationDto = {
  id: string;
  status: string;
  contactId: string;
  contactName: string | null;
  assignedToId: string | null;
  tenantId: string;
  lastMessageAt?: string;
  isDemo?: boolean;
  channel?: string;
  telegramChannelId?: string | null;
};

export type MessageDto = {
  id: string;
  conversationId?: string;
  text: string;
  direction: "INBOUND" | "OUTBOUND";
  status: string;
  createdAt: string;
  correlationId?: string;
  tenantId?: string;
};

const normalizeConversation = (value: unknown): ConversationDto | null => {
  if (!isRecord(value)) return null;

  const id = asString(value.id);
  if (!id) return null;

  return {
    id,
    status: asString(value.status) ?? "open",
    contactId: asString(value.contactId) ?? "",
    contactName: asString(value.contactName) ?? null,
    assignedToId: asString(value.assignedToId) ?? null,
    tenantId: asString(value.tenantId) ?? "",
    lastMessageAt: asString(value.lastMessageAt),
    isDemo: typeof value.isDemo === "boolean" ? value.isDemo : undefined,
    channel: asString(value.channel),
    telegramChannelId: value.telegramChannelId === null ? null : asString(value.telegramChannelId) ?? null,
  };
};

const normalizeConversations = (value: unknown): ConversationDto[] => {
  const source = unwrapData(value);
  if (!Array.isArray(source)) return [];
  return source
    .map(normalizeConversation)
    .filter((conversation): conversation is ConversationDto => conversation !== null);
};

const normalizeMessage = (value: unknown): MessageDto | null => {
  if (!isRecord(value)) return null;

  const id = asString(value.id);
  const text = asString(value.text);
  if (!id || text === undefined) return null;

  return {
    id,
    conversationId: asString(value.conversationId),
    text,
    direction: value.direction === "OUTBOUND" ? "OUTBOUND" : "INBOUND",
    status: asString(value.status) ?? "SENT",
    createdAt: asString(value.createdAt) ?? new Date().toISOString(),
    correlationId: asString(value.correlationId),
    tenantId: asString(value.tenantId),
  };
};

const normalizeMessages = (value: unknown): MessageDto[] => {
  const source = unwrapData(value);
  if (!Array.isArray(source)) return [];
  return source
    .map(normalizeMessage)
    .filter((message): message is MessageDto => message !== null);
};

export const getConversations = async (): Promise<ConversationDto[]> => {
  const res = await apiFetch(`${BASE_URL}/conversations`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to fetch conversations");
  return normalizeConversations(await res.json());
};

export const getMessages = async (
  conversationId: string,
  skip = 0,
  limit = 50,
): Promise<MessageDto[]> => {
  const res = await apiFetch(
    `${BASE_URL}/conversations/${conversationId}/messages?skip=${skip}&limit=${limit}`,
    { headers: authHeaders() },
  );
  if (!res.ok) throw new Error("Failed to fetch messages");
  return normalizeMessages(await res.json());
};

export const sendDomainMessage = async (
  conversationId: string,
  text: string,
  correlationId?: string,
): Promise<{ data: MessageDto }> => {
  const body: { text: string; correlationId?: string } = { text };
  if (correlationId) body.correlationId = correlationId;

  const res = await apiFetch(`${BASE_URL}/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Failed to send message");

  const message = normalizeMessage(unwrapData(await res.json()));
  if (!message) throw new Error("Invalid message response");
  return { data: message };
};

export const updateConversationStatus = async (
  conversationId: string,
  status: string,
): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/conversations/${conversationId}/status`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error("Failed to update status");
};

export const assignConversationApi = async (
  conversationId: string,
  assignedToId: string | null,
): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/conversations/${conversationId}/assign`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({ assignedToId }),
  });
  if (!res.ok) throw new Error("Failed to assign conversation");
};

export const seedConversations = async (): Promise<{ tenantId: string; conversationId: string }> => {
  const res = await apiFetch(`${BASE_URL}/conversations/seed`, {
    method: "POST",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to seed");

  const source = unwrapData(await res.json());
  if (!isRecord(source)) throw new Error("Invalid seed response");
  return {
    tenantId: asString(source.tenantId) ?? "",
    conversationId: asString(source.conversationId) ?? "",
  };
};

export const deleteConversation = async (conversationId: string): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/conversations/${conversationId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to delete conversation");
};

export const createConversationApi = async (
  contactName: string,
): Promise<ConversationDto> => {
  const res = await apiFetch(`${BASE_URL}/conversations`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ contactName }),
  });
  if (!res.ok) throw new Error("Failed to create conversation");

  const conversation = normalizeConversation(unwrapData(await res.json()));
  if (!conversation) throw new Error("Invalid conversation response");
  return conversation;
};

export const getNoteApi = async (conversationId: string): Promise<string> => {
  const res = await apiFetch(`${BASE_URL}/conversations/${conversationId}/note`, {
    headers: authHeaders(),
  });
  if (!res.ok) return "";

  const source = unwrapData(await res.json());
  return isRecord(source) && typeof source.content === "string" ? source.content : "";
};

export const saveNoteApi = async (conversationId: string, content: string): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/conversations/${conversationId}/note`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify({ content }),
  });
  if (!res.ok) throw new Error("Failed to save note");
};

export const bulkActionApi = async (
  ids: string[],
  action: "assign" | "unassign" | "close" | "open",
  payload?: { assigneeId?: string },
): Promise<{ updated: number }> => {
  const res = await apiFetch(`${BASE_URL}/conversations/bulk`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ ids, action, payload }),
  });
  if (!res.ok) throw new Error("Bulk action failed");

  const source = unwrapData(await res.json());
  return {
    updated:
      isRecord(source) && typeof source.updated === "number"
        ? source.updated
        : 0,
  };
};
