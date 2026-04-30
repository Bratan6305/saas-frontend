import type { Chat } from "@/shared/api/chatApi";

export const updateChatStore = (
  prev: Chat[],
  chatId: string,
  updater: (chat: Chat) => Chat
): Chat[] => {
  return prev.map((chat) => (chat.id === chatId ? updater(chat) : chat));
};
