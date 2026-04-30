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
  status: "NEW" | "ACTIVE" | "WAITING" | "CLOSED";
  contactId: string;
  lastMessageAt?: string;
};

export type Message = {
  id: string;
  text: string;
  isMine: boolean;
  status: "sending" | "sent" | "failed";
  createdAt: string;
};

export type Chat = {
  id: string;
  title: string;
  messages: Message[];
  lastMessage?: string;
  status: "NEW" | "ACTIVE" | "WAITING" | "CLOSED";
};

export type Chats = Chat[];
