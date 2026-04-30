import { useState, useEffect, useCallback } from "react";
import {
  getConversations,
  getMessages,
  sendDomainMessage,
  type ConversationDto,
  type MessageDto,
} from "@/shared/api/chatApiDomain";
import type { Chat, Message } from "@/shared/api/chatApi";
import { mapConversationToChat, mapMessageToUI } from "@/shared/lib/chatAdapter";
import { updateChatStore } from "@/shared/lib/updateChatStore";
import { getSocket } from "@/shared/api/socket";
import {
  applyRetryMessage,
  applySendMessage,
} from "@/shared/lib/chatStoreUpdater";

export const useChat = () => {
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [isTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // =======================
  // LOAD
  // =======================

  const loadChats = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const conversations: ConversationDto[] = await getConversations();

      const chats = await Promise.all(
        conversations.map(async (conv: ConversationDto) => {
          const messages: MessageDto[] = await getMessages(conv.id);
          return mapConversationToChat(conv, messages);
        })
      );

      setChats(chats);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load chats");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChats();
  }, [loadChats]);

  useEffect(() => {
    if (chats.length > 0 && !selectedChatId) {
      setSelectedChatId(chats[0].id);
    }
  }, [chats, selectedChatId]);

  // =======================
  // ACTIONS
  // =======================

  const retryMessage = async (message: Message) => {
    if (!selectedChatId) return;

    setChats((prev) =>
      updateChatStore(prev, selectedChatId, (chat) =>
        applyRetryMessage(chat, selectedChatId, message, "sending")
      )
    );

    try {
      await sendDomainMessage(selectedChatId, message.text);
    } catch {
      setChats((prev) =>
        updateChatStore(prev, selectedChatId, (chat) =>
          applyRetryMessage(chat, selectedChatId, message, "failed")
        )
      );
    }
  };

  const sendMessage = async (text: string) => {
    if (isSending || !selectedChatId) return;

    setIsSending(true);

    const correlationId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const tempMessage: Message = {
      id: `temp-${correlationId}`,
      text,
      isMine: true,
      status: "sending",
      createdAt: new Date().toISOString(),
    };

    setChats((prev) =>
      updateChatStore(prev, selectedChatId, (chat) =>
        applySendMessage(chat, selectedChatId, tempMessage)
      )
    );

    try {
      await sendDomainMessage(selectedChatId, text);
    } catch {
      setChats((prev) =>
        updateChatStore(prev, selectedChatId, (chat) =>
          applyRetryMessage(chat, selectedChatId, tempMessage, "failed")
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  // =======================
  // SOCKET EVENTS
  // =======================

  const handleMessageCreated = useCallback(
    (msg: MessageDto) => {
      if (!selectedChatId) return;

      const mapped = mapMessageToUI(msg);

      setChats((prev) =>
        updateChatStore(prev, selectedChatId, (chat) => {
          // Replace temp message by correlationId if backend returns it, else by text match
          const tempIndex = chat.messages.findIndex(
            (m) =>
              m.id.startsWith("temp-") &&
              (("correlationId" in msg && m.id === `temp-${(msg as MessageDto & { correlationId?: string }).correlationId}`) ||
                m.text === mapped.text)
          );

          if (tempIndex !== -1) {
            const updatedMessages = [...chat.messages];
            updatedMessages[tempIndex] = mapped;
            return { ...chat, messages: updatedMessages };
          }

          // Avoid exact duplicate
          if (chat.messages.some((m) => m.id === mapped.id)) return chat;

          return { ...chat, messages: [...chat.messages, mapped] };
        })
      );
    },
    [selectedChatId]
  );

  const handleMessageUpdated = useCallback(
    (msg: MessageDto) => {
      if (!selectedChatId) return;

      const mapped = mapMessageToUI(msg);

      setChats((prev) =>
        updateChatStore(prev, selectedChatId, (chat) => ({
          ...chat,
          messages: chat.messages.map((m) => (m.id === mapped.id ? mapped : m)),
        }))
      );
    },
    [selectedChatId]
  );

  const handleConversationUpdated = useCallback(
    (conv: { id: string; lastMessage?: string }) => {
      setChats((prev) =>
        prev.map((chat) => {
          if (chat.id !== conv.id) return chat;
          return { ...chat, lastMessage: conv.lastMessage ?? chat.lastMessage };
        })
      );
    },
    []
  );

  useEffect(() => {
    const socket = getSocket();

    socket.on("message.created", handleMessageCreated);
    socket.on("message.updated", handleMessageUpdated);
    socket.on("conversation.updated", handleConversationUpdated);

    return () => {
      socket.off("message.created", handleMessageCreated);
      socket.off("message.updated", handleMessageUpdated);
      socket.off("conversation.updated", handleConversationUpdated);
    };
  }, [handleMessageCreated, handleMessageUpdated, handleConversationUpdated]);

  // =======================
  // CURRENT CHAT
  // =======================

  const currentChat = chats.find((chat) => chat.id === selectedChatId) ?? null;

  return {
    chats,
    currentChat,
    selectedChatId,
    isTyping,
    isSending,
    isLoading,
    error,
    setSelectedChatId,
    loadChats,
    sendMessage,
    retryMessage,
  };
};
