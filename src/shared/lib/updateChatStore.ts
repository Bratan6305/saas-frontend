import type { Chat } from "@/shared/api/chatApi";

export const updateChatStore = (
  prev: Chat[],
  updater: (chat: Chat) => Chat
): Chat[] => {
  return prev.map((chat) => updater(chat));
};