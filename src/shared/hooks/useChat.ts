import { useState, useEffect } from "react";
import { chatApi } from "@/shared/api/chatApi";
import type { Chat, Message } from "@/shared/api/chatApi";
import { mapConversationToChat } from "@/shared/lib/chatAdapter";
import { socket } from "@/shared/api/socket";
import { updateChatStore } from "@/shared/lib/updateChatStore";
import {
  applyMessageProcessed,
  applyMessageUpdated,
  applyRetryMessage,
  applySendMessage,
} from "@/shared/lib/chatStoreUpdater";

export const useChat = () => {
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // =======================
  // LOAD
  // =======================

  const loadChats = async () => {
    setIsLoading(true);

    try {
      const conversations = await chatApi.getConversations();

      const chats = await Promise.all(
        conversations.map(async (conv) => {
          const messages = await chatApi.getMessages(conv.id);
          return mapConversationToChat(conv, messages);
        })
      );

      setChats(chats);
    } finally {
      setIsLoading(false);
    }
  };

  // =======================
  // SOCKETS
  // =======================

  useEffect(() => {
    socket.on("message.processed", (event) => {
      const { conversationId, message } = event;

      setChats((prev) =>
        updateChatStore(prev, (chat) =>
          applyMessageProcessed(chat, conversationId, message)
        )
      );
    });

    socket.on("message.updated", (event) => {
      const { messageId, status } = event;

      setChats((prev) =>
        updateChatStore(prev, (chat) =>
          applyMessageUpdated(chat, messageId, status)
        )
      );
    });

    return () => {
      socket.off("message.processed");
      socket.off("message.updated");
    };
  }, []);

  // =======================
  // RETRY
  // =======================

  const retryMessage = async (message: Message) => {
    if (!selectedChatId) return;

    setChats((prev) =>
      updateChatStore(prev, (chat) =>
        applyRetryMessage(chat, selectedChatId, message, "sending")
      )
    );

    try {
      await chatApi.sendDomainMessage(selectedChatId, message.text);
    } catch {
      setChats((prev) =>
        updateChatStore(prev, (chat) =>
          applyRetryMessage(chat, selectedChatId, message, "failed")
        )
      );
    }
  };

  // =======================
  // SEND
  // =======================

  const sendMessage = async (text: string) => {
    if (isSending) return;
    if (!selectedChatId) return;

    setIsSending(true);

    const tempMessage: Message = {
      id: "temp-" + Date.now(),
      text,
      isMine: true,
      status: "sending",
      createdAt: new Date().toISOString(),
    };

    // optimistic UI
    setChats((prev) =>
      updateChatStore(prev, (chat) =>
        applySendMessage(chat, selectedChatId, tempMessage)
      )
    );

    try {
      await chatApi.sendDomainMessage(selectedChatId, text);
    } catch {
      setChats((prev) =>
        updateChatStore(prev, (chat) =>
          applyRetryMessage(chat, selectedChatId, tempMessage, "failed")
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  // =======================
  // CURRENT CHAT
  // =======================

  const currentChat =
    chats.find((chat) => chat.id === selectedChatId) || null;

  return {
    chats,
    currentChat,
    selectedChatId,
    isTyping,
    isSending,
    isLoading,
    setSelectedChatId,
    loadChats,
    sendMessage,
    retryMessage,
  };
};