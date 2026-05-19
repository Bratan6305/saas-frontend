// UI domain types — used by components and store updaters
// API calls live in chatApiDomain.ts

export type MessageDto = {
  id: string;
  conversationId?: string;
  text: string;
  direction: "INBOUND" | "OUTBOUND";
  status: "RECEIVED" | "PROCESSING" | "PROCESSED" | "EXECUTED" | "FAILED" | "SENT";
  createdAt: string;
  correlationId?: string;
};

export type ConversationDto = {
  id: string;
  status: "open" | "pending" | "resolved" | "closed";
  contactId: string;
  tenantId: string;
  lastMessageAt?: string;
};

export type Message = {
  id: string;
  text: string;
  isMine: boolean;
  status: "sending" | "sent" | "failed";
  createdAt: string;
  conversationId?: string;
};

export type Chat = {
  id: string;
  title: string;
  messages: Message[];
  lastMessage?: string;
  lastMessageAt?: string;
  status: "NEW" | "OPEN" | "PENDING" | "CLOSED";
  tenantId: string;
  contactId?: string;
  assignedToId?: string | null;
  unreadCount: number;
  isDemo?: boolean;
  channel?: string;
  telegramChannelId?: string | null;
  reminder?: string | null;
};

export type Chats = Chat[];
