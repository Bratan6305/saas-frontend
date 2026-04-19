import { chatsMock } from "../api/mockData";

import type { Conversation } from "@/entities/conversation/types";
import type { Message as DomainMessage } from "@/entities/message/types";

// =======================
// ✅ DOMAIN TYPES (НОВОЕ)
// =======================

export type ConversationDto = Conversation;
export type MessageDto = DomainMessage;

// =======================
// ⚠️ LEGACY TYPES (ПОКА ОСТАВЛЯЕМ)
// =======================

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

// =======================
// 🚀 API
// =======================

export const chatApi = {
  // =======================
  // ⚠️ СТАРОЕ (НЕ ТРОГАЕМ ПОКА)
  // =======================

  getChats: async (): Promise<Chats> => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve(chatsMock);
      }, 500);
    });
  },

  sendMessage: async (chatId: string, text: string): Promise<Message> => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          id: Date.now().toString(),
          text: "Auto reply: " + text,
          isMine: false,
          status: "sent",
          createdAt: new Date().toISOString(),
        });
      }, 1000);
    });
  },

  // =======================
  // 🔥 НОВОЕ (DOMAIN API)
  // =======================

  getConversations: async (): Promise<ConversationDto[]> => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          {
            id: "1",
            status: "ACTIVE",
            contactId: "contact-1",
          },
          {
            id: "2",
            status: "NEW",
            contactId: "contact-2",
          },
        ]);
      }, 500);
    });
  },

  getMessages: async (
    conversationId: string
  ): Promise<MessageDto[]> => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          {
            id: "m1",
            conversationId,
            text: "Hello",
            direction: "INBOUND",
            status: "PROCESSED",
            createdAt: new Date().toISOString(),
          },
          {
            id: "m2",
            conversationId,
            text: "Hi!",
            direction: "OUTBOUND",
            status: "PROCESSED",
            createdAt: new Date().toISOString(),
          },
        ]);
      }, 500);
    });
  },

  // ❗ ВАЖНО: НОВЫЙ send (без автоответа)

  sendDomainMessage: async (
    conversationId: string,
    text: string
  ): Promise<{ success: boolean }> => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true });
      }, 500);
    });
  },
};