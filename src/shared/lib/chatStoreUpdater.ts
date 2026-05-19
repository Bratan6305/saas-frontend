import type { Chat, Message } from "@/shared/api/chatApi";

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
      msg.id === message.id ? { ...msg, status } : msg
    ),
  };
};
