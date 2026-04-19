import type { Chat, Message } from "@/shared/api/chatApi";
import { mapMessageToUI } from "@/shared/lib/chatAdapter";

export const applyMessageProcessed = (
  chat: Chat,
  conversationId: string,
  message: any
): Chat => {
  if (chat.id !== conversationId) return chat;

  const hasTemp = chat.messages.some((msg) =>
    msg.id.startsWith("temp-")
  );

  return {
    ...chat,
    messages: hasTemp
      ? chat.messages.map((msg) =>
          msg.id.startsWith("temp-")
            ? mapMessageToUI(message)
            : msg
        )
      : [...chat.messages, mapMessageToUI(message)],
    lastMessage: message.text,
  };
};

export const applyMessageUpdated = (
  chat: Chat,
  messageId: string,
  status: "sending" | "sent" | "failed"
): Chat => {
  return {
    ...chat,
    messages: chat.messages.map((msg) =>
      msg.id === messageId
        ? { ...msg, status }
        : msg
    ),
  };
};

export const applySendMessage = (
  chat: Chat,
  selectedChatId: string,
  tempMessage: Message
): Chat => {
  if (chat.id !== selectedChatId) return chat;

  return {
    ...chat,
    messages: [...chat.messages, tempMessage],
  };
};

export const applyRetryMessage = (
  chat: Chat,
  selectedChatId: string,
  message: Message,
  status: "sending" | "failed"
): Chat => {
  if (chat.id !== selectedChatId) return chat;

  return {
    ...chat,
    messages: chat.messages.map((msg) =>
      msg.id === message.id
        ? { ...msg, status }
        : msg
    ),
  };
};

