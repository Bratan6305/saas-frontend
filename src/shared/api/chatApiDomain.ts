const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

// =======================
// TYPES
// =======================

export type ConversationDto = {
  id: string;
  status: "NEW" | "ACTIVE" | "WAITING" | "CLOSED";
  contactId: string;
  lastMessageAt?: string;
};

export type MessageDto = {
  id: string;
  conversationId?: string;
  text: string;
  direction: "INBOUND" | "OUTBOUND";
  status: "RECEIVED" | "PROCESSING" | "PROCESSED" | "EXECUTED" | "FAILED" | "SENT";
  createdAt: string;
  correlationId?: string;
};

// =======================
// API
// =======================

export const getConversations = async (): Promise<ConversationDto[]> => {
  const res = await fetch(`${BASE_URL}/conversations`);

  if (!res.ok) {
    throw new Error("Failed to fetch conversations");
  }

  const json: { data: ConversationDto[] } = await res.json();
  return json.data;
};

export const getMessages = async (conversationId: string): Promise<MessageDto[]> => {
  const res = await fetch(`${BASE_URL}/conversations/${conversationId}/messages`);

  if (!res.ok) {
    throw new Error("Failed to fetch messages");
  }

  const json: { data: MessageDto[] } = await res.json();
  return json.data;
};

export const sendDomainMessage = async (
  conversationId: string,
  text: string
): Promise<{ data: MessageDto }> => {
  const res = await fetch(`${BASE_URL}/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

  if (!res.ok) {
    throw new Error("Failed to send message");
  }

  return res.json();
};
