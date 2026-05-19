import { useState, useEffect, useCallback, useRef } from "react";
import {
  getConversations,
  getMessages,
  sendDomainMessage,
  updateConversationStatus,
  assignConversationApi,
  seedConversations,
  deleteConversation as deleteConversationApi,
  createConversationApi,
  type ConversationDto,
  type MessageDto,
} from "@/shared/api/chatApiDomain";
import type { Chat, Message } from "@/shared/api/chatApi";
import { mapConversationToChat, mapConvStatus, mapMessageToUI } from "@/shared/lib/chatAdapter";
import type { AuthState } from "@/shared/api/authApi";
import { updateChatStore } from "@/shared/lib/updateChatStore";
import { getSocket, resetSocket } from "@/shared/api/socket";
import {
  applyRetryMessage,
  applySendMessage,
} from "@/shared/lib/chatStoreUpdater";

const PAGE_SIZE = 50;

const sortByLastMessageAt = (chats: Chat[]): Chat[] =>
  [...chats].sort((a, b) => {
    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    return bTime - aTime;
  });

export const useChat = (auth: AuthState | null = null) => {
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [remoteTyping, setRemoteTyping] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMoreMessages, setHasMoreMessages] = useState<Record<string, boolean>>({});

  const [socketStatus, setSocketStatus] = useState<"connected" | "reconnecting" | "reconnected">("connected");

  const tenantIdRef = useRef<string | null>(null);
  const selectedChatIdRef = useRef<string | null>(null);
  const isLoadingMoreRef = useRef(false);
  const apiOffsets = useRef<Record<string, number>>({});
  const draftsRef = useRef<Record<string, string>>({});
  const typingStateRef = useRef<Record<string, boolean>>({});
  const typingDebounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const remoteTypingTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const chatsRef = useRef<Chat[]>([]);
  const pendingSelectChatIdRef = useRef<string | null>(null);
  const hasConnectedRef = useRef(false);
  const reconnectedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeTokenRef = useRef<string | null>(null);
  const authTenantIdRef = useRef<string | null>(null);
  const loadSeqRef = useRef(0);
  const mountedRef = useRef(false);

  const authToken = auth?.token ?? null;
  const authTenantId = auth?.user.tenantId ?? null;
  const isEnabled = Boolean(authToken && authTenantId);

  const clearRuntimeTimers = useCallback(() => {
    Object.values(typingDebounceRef.current).forEach(clearTimeout);
    Object.values(remoteTypingTimeoutsRef.current).forEach(clearTimeout);
    typingDebounceRef.current = {};
    remoteTypingTimeoutsRef.current = {};
    if (reconnectedTimerRef.current) {
      clearTimeout(reconnectedTimerRef.current);
      reconnectedTimerRef.current = null;
    }
  }, []);

  const clearLocalChatState = useCallback(() => {
    setChats([]);
    setSelectedChatId(null);
    setRemoteTyping({});
    setIsLoading(false);
    setIsSending(false);
    setIsLoadingMore(false);
    setError(null);
    setHasMoreMessages({});
    tenantIdRef.current = authTenantIdRef.current;
    selectedChatIdRef.current = null;
    isLoadingMoreRef.current = false;
    apiOffsets.current = {};
    draftsRef.current = {};
    typingStateRef.current = {};
    chatsRef.current = [];
    pendingSelectChatIdRef.current = null;
  }, []);

  const isCurrentAuth = useCallback(
    (token: string | null = authToken) =>
      mountedRef.current &&
      isEnabled &&
      token !== null &&
      activeTokenRef.current === token,
    [authToken, isEnabled],
  );

  const isTenantAllowed = useCallback((tenantId?: string | null) => {
    const currentTenantId = authTenantIdRef.current;
    return Boolean(tenantId && currentTenantId && tenantId === currentTenantId);
  }, []);

  const getTenantChat = useCallback(
    (chatId: string): Chat | null => {
      const chat = chatsRef.current.find((item) => item.id === chatId) ?? null;
      return chat && isTenantAllowed(chat.tenantId) ? chat : null;
    },
    [isTenantAllowed],
  );

  const getAuthedSocket = useCallback(() => {
    if (!authToken || !isCurrentAuth(authToken)) return null;
    return getSocket(authToken);
  }, [authToken, isCurrentAuth]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      clearRuntimeTimers();
    };
  }, [clearRuntimeTimers]);

  useEffect(() => {
    authTenantIdRef.current = authTenantId;
    tenantIdRef.current = authTenantId;

    if (!isEnabled || !authToken) {
      activeTokenRef.current = null;
      loadSeqRef.current += 1;
      clearRuntimeTimers();
      clearLocalChatState();
      resetSocket();
      return;
    }

    if (activeTokenRef.current !== authToken) {
      activeTokenRef.current = authToken;
      loadSeqRef.current += 1;
      hasConnectedRef.current = false;
      clearRuntimeTimers();
      clearLocalChatState();
      resetSocket();
    }
  }, [authToken, authTenantId, isEnabled, clearLocalChatState, clearRuntimeTimers]);

  // =======================
  // LOAD
  // =======================

  const loadChats = useCallback(async () => {
    if (!authToken || !authTenantId || !isCurrentAuth(authToken)) return;

    const requestToken = authToken;
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const conversations: ConversationDto[] = await getConversations();
      if (seq !== loadSeqRef.current || !isCurrentAuth(requestToken)) return;

      const tenantConversations = conversations.filter((conversation) =>
        isTenantAllowed(conversation.tenantId)
      );

      const loaded = await Promise.all(
        tenantConversations.map(async (conv: ConversationDto) => {
          try {
            const messages: MessageDto[] = await getMessages(conv.id, 0, PAGE_SIZE);
            const tenantMessages = messages.filter(
              (message) => !message.tenantId || isTenantAllowed(message.tenantId)
            );
            apiOffsets.current[conv.id] = tenantMessages.length;
            return mapConversationToChat(conv, tenantMessages);
          } catch {
            apiOffsets.current[conv.id] = 0;
            return mapConversationToChat(conv, []);
          }
        })
      );

      if (seq !== loadSeqRef.current || !isCurrentAuth(requestToken)) return;

      const hasMore: Record<string, boolean> = {};
      loaded.forEach((chat) => {
        hasMore[chat.id] = chat.messages.length === PAGE_SIZE;
      });

      setHasMoreMessages(hasMore);
      setChats(sortByLastMessageAt(loaded));
    } catch (e) {
      if (seq === loadSeqRef.current && isCurrentAuth(requestToken)) {
        setError(e instanceof Error ? e.message : "Failed to load chats");
      }
    } finally {
      if (seq === loadSeqRef.current && isCurrentAuth(requestToken)) {
        setIsLoading(false);
      }
    }
  }, [authToken, authTenantId, isCurrentAuth, isTenantAllowed]);

  const loadDemoData = useCallback(async () => {
    const requestToken = authToken;
    if (!requestToken || !isCurrentAuth(requestToken)) return;
    setIsLoading(true);
    setError(null);
    try {
      await seedConversations();
    } catch (e) {
      if (isCurrentAuth(requestToken)) {
        setError(e instanceof Error ? e.message : "Failed to seed conversations");
        setIsLoading(false);
      }
      return;
    }
    if (isCurrentAuth(requestToken)) await loadChats();
  }, [authToken, isCurrentAuth, loadChats]);

  useEffect(() => {
    if (!isEnabled) return;
    loadChats();
  }, [isEnabled, loadChats]);

  // Keep refs in sync — runs after every chats/selectedChatId change
  useEffect(() => {
    const chat = chats.find((c) => c.id === selectedChatId);
    tenantIdRef.current = chat && isTenantAllowed(chat.tenantId)
      ? chat.tenantId
      : authTenantIdRef.current;
    selectedChatIdRef.current = selectedChatId;
  }, [chats, selectedChatId, isTenantAllowed]);

  // Re-join tenant room whenever tenantId becomes available or changes.
  useEffect(() => {
    const tenantId = authTenantIdRef.current;
    const socket = getAuthedSocket();
    if (!tenantId || !socket) return;
    socket.emit("join_tenant", tenantId);
  }, [chats, selectedChatId, getAuthedSocket]);

  // After reconnect: re-join room + merge any messages missed during disconnect
  const syncAfterReconnect = useCallback(async () => {
    if (!authToken || !isCurrentAuth(authToken)) return;
    const requestToken = authToken;

    try {
      const conversations = await getConversations();
      if (!isCurrentAuth(requestToken)) return;
      const tenantConversations = conversations.filter((conversation) =>
        isTenantAllowed(conversation.tenantId)
      );
      setChats((prev) =>
        sortByLastMessageAt(
          prev.map((chat) => {
            if (!isTenantAllowed(chat.tenantId)) return chat;
            const fresh = tenantConversations.find((c) => c.id === chat.id);
            if (!fresh) return chat;
            return {
              ...chat,
              status: mapConvStatus(fresh.status),
              assignedToId: fresh.assignedToId,
              lastMessageAt: fresh.lastMessageAt ?? chat.lastMessageAt,
            };
          })
        )
      );
    } catch {
      // Keep current cached state if metadata refresh fails.
    }

    const chatId = selectedChatIdRef.current;
    if (!chatId || !getTenantChat(chatId)) return;
    try {
      const fresh = await getMessages(chatId, 0, PAGE_SIZE);
      if (!isCurrentAuth(requestToken)) return;
      if (fresh.length === 0) return;

      const mappedFresh = fresh
        .filter((message) => !message.tenantId || isTenantAllowed(message.tenantId))
        .map(mapMessageToUI);

      setChats((prev) =>
        prev.map((chat) => {
          if (chat.id !== chatId || !isTenantAllowed(chat.tenantId)) return chat;

          const freshById = new Map(mappedFresh.map((m) => [m.id, m]));
          const tempMessages = chat.messages.filter((m) => m.id.startsWith("temp-"));
          const newerMessages = chat.messages.filter(
            (m) => !m.id.startsWith("temp-") && !freshById.has(m.id)
          );
          return {
            ...chat,
            messages: [...mappedFresh, ...newerMessages, ...tempMessages].sort(
              (a, b) =>
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            ),
          };
        })
      );
    } catch {
      // Keep cached messages if reconnect history refresh fails.
    }
  }, [authToken, getTenantChat, isCurrentAuth, isTenantAllowed]);

  useEffect(() => {
    if (!isEnabled) return;
    const socket = getAuthedSocket();
    if (!socket) return;

    // Mark initial connection so we can distinguish reconnections
    if (socket.connected) hasConnectedRef.current = true;

    const handleConnect = async () => {
      if (hasConnectedRef.current) {
        // True reconnection — show indicator, then clear after 3s
        setSocketStatus("reconnected");
        if (reconnectedTimerRef.current) clearTimeout(reconnectedTimerRef.current);
        reconnectedTimerRef.current = setTimeout(() => setSocketStatus("connected"), 3000);
      }
      hasConnectedRef.current = true;

      const tenantId = authTenantIdRef.current;
      if (!tenantId) return;
      socket.emit("join_tenant", tenantId);
      await new Promise((r) => setTimeout(r, 50));
      await syncAfterReconnect();
    };

    const handleDisconnect = () => {
      if (isCurrentAuth(authToken)) setSocketStatus("reconnecting");
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    if (!socket.connected) socket.connect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      if (reconnectedTimerRef.current) clearTimeout(reconnectedTimerRef.current);
    };
  }, [authToken, getAuthedSocket, isCurrentAuth, isEnabled, syncAfterReconnect]);

  // =======================
  // DRAFT PER CHAT
  // =======================

  const saveDraft = useCallback((chatId: string, text: string) => {
    draftsRef.current[chatId] = text;
  }, []);

  // =======================
  // TYPING INDICATOR
  // =======================

  const emitTyping = useCallback((chatId: string, typing: boolean) => {
    const tenantId = authTenantIdRef.current;
    const socket = getAuthedSocket();
    if (!tenantId || !socket || !getTenantChat(chatId)) return;

    if (typingDebounceRef.current[chatId]) {
      clearTimeout(typingDebounceRef.current[chatId]);
      delete typingDebounceRef.current[chatId];
    }

    if (typing) {
      if (!typingStateRef.current[chatId]) {
        typingStateRef.current[chatId] = true;
        socket.emit("typing.start", { conversationId: chatId, tenantId });
      }
      typingDebounceRef.current[chatId] = setTimeout(() => {
        typingStateRef.current[chatId] = false;
        delete typingDebounceRef.current[chatId];
        socket.emit("typing.stop", { conversationId: chatId, tenantId });
      }, 3000);
    } else {
      if (typingStateRef.current[chatId]) {
        typingStateRef.current[chatId] = false;
        socket.emit("typing.stop", { conversationId: chatId, tenantId });
      }
    }
  }, [getAuthedSocket, getTenantChat]);

  // =======================
  // SELECT CHAT (resets unread)
  // =======================

  const selectChat = useCallback(async (chatId: string) => {
    const requestToken = authToken;
    if (!requestToken || !isCurrentAuth(requestToken)) return;

    const selectedTenantChat = getTenantChat(chatId);
    if (!selectedTenantChat) return;

    setSelectedChatId(chatId);
    selectedChatIdRef.current = chatId;
    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId ? { ...chat, unreadCount: 0 } : chat
      )
    );

    const tenantId = authTenantIdRef.current;
    const socket = getAuthedSocket();
    if (tenantId && socket) {
      socket.emit("conversation.read", { conversationId: chatId, tenantId });
    }

    try {
      const fresh = await getMessages(chatId, 0, PAGE_SIZE);
      if (!isCurrentAuth(requestToken) || !getTenantChat(chatId)) return;
      if (fresh.length === 0) return;

      const mappedFresh = fresh
        .filter((message) => !message.tenantId || isTenantAllowed(message.tenantId))
        .map(mapMessageToUI);

      setChats((prev) =>
        prev.map((chat) => {
          if (chat.id !== chatId || !isTenantAllowed(chat.tenantId)) return chat;

          const freshById = new Map(mappedFresh.map((m) => [m.id, m]));
          const tempMessages = chat.messages.filter((m) => m.id.startsWith("temp-"));
          const newerMessages = chat.messages.filter(
            (m) => !m.id.startsWith("temp-") && !freshById.has(m.id)
          );
          return {
            ...chat,
            messages: [...mappedFresh, ...newerMessages, ...tempMessages].sort(
              (a, b) =>
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            ),
          };
        })
      );
    } catch {
      // Keep cached messages if foreground refresh fails.
    }
  }, [authToken, getAuthedSocket, getTenantChat, isCurrentAuth, isTenantAllowed]);

  // Auto-select first chat — placed after selectChat declaration to avoid TDZ error
  useEffect(() => {
    const pendingChatId = pendingSelectChatIdRef.current;
    if (pendingChatId && chats.some((chat) => chat.id === pendingChatId && isTenantAllowed(chat.tenantId))) {
      pendingSelectChatIdRef.current = null;
      selectChat(pendingChatId);
      return;
    }

    if (chats.length > 0 && !selectedChatId) {
      const firstChat = chats.find((chat) => isTenantAllowed(chat.tenantId));
      if (!firstChat) return;
      // Pre-populate tenantIdRef so selectChat can emit conversation.read immediately
      tenantIdRef.current = firstChat.tenantId;
      selectChat(firstChat.id);
    }
  }, [chats, selectedChatId, selectChat, isTenantAllowed]);

  // =======================
  // PAGINATION
  // =======================

  const loadMoreMessages = useCallback(async () => {
    const chatId = selectedChatIdRef.current;
    const requestToken = authToken;
    if (!requestToken || !isCurrentAuth(requestToken) || !chatId || isLoadingMoreRef.current || !getTenantChat(chatId)) return;

    const skip = apiOffsets.current[chatId] ?? 0;
    isLoadingMoreRef.current = true;
    setIsLoadingMore(true);

    try {
      const older = await getMessages(chatId, skip, PAGE_SIZE);
      if (!isCurrentAuth(requestToken) || !getTenantChat(chatId)) return;
      const tenantOlder = older.filter(
        (message) => !message.tenantId || isTenantAllowed(message.tenantId)
      );

      if (tenantOlder.length < PAGE_SIZE) {
        setHasMoreMessages((prev) => ({ ...prev, [chatId]: false }));
      }

      apiOffsets.current[chatId] = skip + tenantOlder.length;

      if (tenantOlder.length === 0) return;

      const mappedOlder = tenantOlder.map(mapMessageToUI);

      setChats((prev) =>
        prev.map((chat) => {
          if (chat.id !== chatId) return chat;
          const existingIds = new Set(chat.messages.map((m) => m.id));
          const newOnes = mappedOlder.filter((m) => !existingIds.has(m.id));
          if (newOnes.length === 0) return chat;
          return { ...chat, messages: [...newOnes, ...chat.messages] };
        })
      );
    } catch {
      // user can retry by pressing the button again
    } finally {
      isLoadingMoreRef.current = false;
      if (isCurrentAuth(requestToken)) setIsLoadingMore(false);
    }
  }, [authToken, getTenantChat, isCurrentAuth, isTenantAllowed]);

  // =======================
  // ACTIONS
  // =======================

  const retryMessage = async (message: Message) => {
    const chatId = selectedChatId;
    const requestToken = authToken;
    if (!requestToken || !isCurrentAuth(requestToken) || !chatId || !getTenantChat(chatId)) return;

    setChats((prev) =>
      updateChatStore(prev, chatId, (chat) =>
        applyRetryMessage(chat, chatId, message, "sending")
      )
    );

    try {
      await sendDomainMessage(chatId, message.text);
    } catch {
      if (isCurrentAuth(requestToken) && getTenantChat(chatId)) {
        setChats((prev) =>
          updateChatStore(prev, chatId, (chat) =>
            applyRetryMessage(chat, chatId, message, "failed")
          )
        );
      }
    }
  };

  const sendMessage = async (text: string) => {
    const chatId = selectedChatId;
    const requestToken = authToken;
    if (!requestToken || !isCurrentAuth(requestToken) || isSending || !chatId || !getTenantChat(chatId)) return;

    setIsSending(true);
    delete draftsRef.current[chatId];
    emitTyping(chatId, false);

    const correlationId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const now = new Date().toISOString();

    const tempMessage: Message = {
      id: `temp-${correlationId}`,
      text,
      isMine: true,
      status: "sending",
      createdAt: now,
    };

    setChats((prev) =>
      sortByLastMessageAt(
        updateChatStore(prev, chatId, (chat) => ({
          ...applySendMessage(chat, chatId, tempMessage),
          lastMessageAt: now,
          lastMessage: text,
        }))
      )
    );

    try {
      const response = await sendDomainMessage(chatId, text, correlationId);
      if (!isCurrentAuth(requestToken) || !getTenantChat(chatId)) return;
      const serverMessage = response.data;
      if (serverMessage.tenantId && !isTenantAllowed(serverMessage.tenantId)) return;

      setChats((prev) =>
        sortByLastMessageAt(
          updateChatStore(prev, chatId, (chat) => {
            const tempIndex = chat.messages.findIndex(
              (m) =>
                m.id === tempMessage.id ||
                (serverMessage.correlationId &&
                  m.id === `temp-${serverMessage.correlationId}`)
            );

            const mappedMessage = mapMessageToUI(serverMessage);

            if (tempIndex !== -1) {
              const updatedMessages = [...chat.messages];
              updatedMessages[tempIndex] = mappedMessage;
              return {
                ...chat,
                messages: updatedMessages.sort(
                  (a, b) =>
                    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
                ),
              };
            }

            if (chat.messages.some((m) => m.id === mappedMessage.id)) {
              return chat;
            }

            return {
              ...chat,
              messages: [...chat.messages, mappedMessage].sort(
                (a, b) =>
                  new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
              ),
            };
          })
        )
      );
    } catch {
      if (isCurrentAuth(requestToken) && getTenantChat(chatId)) {
        setChats((prev) =>
          updateChatStore(prev, chatId, (chat) =>
            applyRetryMessage(chat, chatId, tempMessage, "failed")
          )
        );
      }
    } finally {
      if (isCurrentAuth(requestToken)) setIsSending(false);
    }
  };

  // =======================
  // STATUS & ASSIGNMENT ACTIONS
  // =======================

  const changeConversationStatus = useCallback(async (chatId: string, status: string) => {
    const requestToken = authToken;
    const existingChat = getTenantChat(chatId);
    if (!requestToken || !isCurrentAuth(requestToken) || !existingChat) return;
    const previousStatus = existingChat.status;
    // Optimistic update
    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId && isTenantAllowed(chat.tenantId)
          ? { ...chat, status: mapConvStatus(status) }
          : chat
      )
    );
    try {
      await updateConversationStatus(chatId, status);
    } catch (e) {
      if (!isCurrentAuth(requestToken)) return;
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === chatId && isTenantAllowed(chat.tenantId)
            ? { ...chat, status: previousStatus }
            : chat
        )
      );
      setError(e instanceof Error ? e.message : "Failed to update status");
    }
  }, [authToken, getTenantChat, isCurrentAuth, isTenantAllowed]);

  const assignConversation = useCallback(async (chatId: string, assignedToId: string | null) => {
    const requestToken = authToken;
    const existingChat = getTenantChat(chatId);
    if (!requestToken || !isCurrentAuth(requestToken) || !existingChat) return;
    const previousAssignedToId = existingChat.assignedToId;
    // Optimistic update
    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId && isTenantAllowed(chat.tenantId) ? { ...chat, assignedToId } : chat
      )
    );
    try {
      await assignConversationApi(chatId, assignedToId);
    } catch (e) {
      if (!isCurrentAuth(requestToken)) return;
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === chatId && isTenantAllowed(chat.tenantId)
            ? { ...chat, assignedToId: previousAssignedToId }
            : chat
        )
      );
      setError(e instanceof Error ? e.message : "Failed to assign conversation");
    }
  }, [authToken, getTenantChat, isCurrentAuth, isTenantAllowed]);

  const resetChats = useCallback(() => {
    clearRuntimeTimers();
    clearLocalChatState();
  }, [clearLocalChatState, clearRuntimeTimers]);

  const createConversation = useCallback(async (contactName: string) => {
    const requestToken = authToken;
    if (!requestToken || !isCurrentAuth(requestToken)) return;
    setError(null);
    try {
      const conv = await createConversationApi(contactName);
      if (!isCurrentAuth(requestToken)) return;
      if (conv.tenantId && !isTenantAllowed(conv.tenantId)) return;
      pendingSelectChatIdRef.current = conv.id;
      // Reload to get the full conversation with messages array populated
      await loadChats();
    } catch (e) {
      if (isCurrentAuth(requestToken)) {
        setError(e instanceof Error ? e.message : "Failed to create conversation");
      }
    }
  }, [authToken, isCurrentAuth, isTenantAllowed, loadChats]);

  const deleteChat = useCallback(async (chatId: string) => {
    const requestToken = authToken;
    if (!requestToken || !isCurrentAuth(requestToken) || !getTenantChat(chatId)) return;
    const wasSelected = selectedChatIdRef.current === chatId;

    setChats((prev) => prev.filter((c) => c.id !== chatId));

    if (wasSelected) {
      // Pick adjacent chat: same index position after removal, then one before, then nothing
      const current = chatsRef.current;
      const idx = current.findIndex((c) => c.id === chatId);
      const remaining = current.filter((c) => c.id !== chatId && isTenantAllowed(c.tenantId));
      const next = remaining[idx] ?? remaining[Math.max(0, idx - 1)] ?? null;

      if (next) {
        tenantIdRef.current = next.tenantId;
        selectChat(next.id);
      } else {
        setSelectedChatId(null);
        selectedChatIdRef.current = null;
      }
    }

    try {
      await deleteConversationApi(chatId);
    } catch (e) {
      if (isCurrentAuth(requestToken)) {
        setError(e instanceof Error ? e.message : "Failed to delete conversation");
        await loadChats();
      }
    }
  }, [authToken, getTenantChat, isCurrentAuth, isTenantAllowed, loadChats, selectChat]);

  // =======================
  // SOCKET EVENTS
  // =======================

  const handleMessageCreated = useCallback(
    (msg: MessageDto) => {
      if (!msg.conversationId) return;
      if (msg.tenantId && !isTenantAllowed(msg.tenantId)) return;

      const conversationId = msg.conversationId;

      if (!getTenantChat(conversationId)) {
        loadChats();
        return;
      }

      const mapped = mapMessageToUI(msg);
      const isCurrentChat = conversationId === selectedChatIdRef.current;
      const isInbound = msg.direction === "INBOUND";

      setChats((prev) =>
        sortByLastMessageAt(
          updateChatStore(prev, conversationId, (chat) => {
            if (!isTenantAllowed(chat.tenantId)) return chat;
            const tempIndex = chat.messages.findIndex(
              (m) =>
                m.id.startsWith("temp-") &&
                msg.correlationId &&
                m.id === `temp-${msg.correlationId}`
            );

            let updatedMessages: Message[];

            if (tempIndex !== -1) {
              updatedMessages = [...chat.messages];
              updatedMessages[tempIndex] = mapped;
              updatedMessages = updatedMessages.sort(
                (a, b) =>
                  new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
              );
            } else if (chat.messages.some((m) => m.id === mapped.id)) {
              updatedMessages = chat.messages;
            } else {
              updatedMessages = [...chat.messages, mapped].sort(
                (a, b) =>
                  new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
              );
            }

            return {
              ...chat,
              messages: updatedMessages,
              lastMessage: msg.text,
              lastMessageAt: msg.createdAt ?? new Date().toISOString(),
              unreadCount: Math.max(
                0,
                isInbound && !isCurrentChat
                  ? (chat.unreadCount ?? 0) + 1
                  : chat.unreadCount ?? 0
              ),
            };
          })
        )
      );
    },
    [getTenantChat, isTenantAllowed, loadChats]
  );

  const handleMessageUpdated = useCallback(
    (msg: MessageDto) => {
      if (!msg.conversationId) return;
      if (msg.tenantId && !isTenantAllowed(msg.tenantId)) return;

      const conversationId = msg.conversationId;
      if (!getTenantChat(conversationId)) return;
      const mapped = mapMessageToUI(msg);

      setChats((prev) =>
        updateChatStore(prev, conversationId, (chat) => {
          if (!isTenantAllowed(chat.tenantId)) return chat;
          const exists = chat.messages.some((m) => m.id === mapped.id);
          if (!exists) return chat;

          return {
            ...chat,
            messages: chat.messages.map((m) =>
              m.id === mapped.id ? mapped : m
            ),
          };
        })
      );
    },
    [getTenantChat, isTenantAllowed]
  );

  const handleTypingStart = useCallback(
    ({ conversationId }: { conversationId: string }) => {
      if (!getTenantChat(conversationId)) return;
      if (remoteTypingTimeoutsRef.current[conversationId]) {
        clearTimeout(remoteTypingTimeoutsRef.current[conversationId]);
      }
      setRemoteTyping((prev) => ({ ...prev, [conversationId]: true }));
      remoteTypingTimeoutsRef.current[conversationId] = setTimeout(() => {
        if (!getTenantChat(conversationId)) {
          delete remoteTypingTimeoutsRef.current[conversationId];
          return;
        }
        setRemoteTyping((prev) => ({ ...prev, [conversationId]: false }));
        delete remoteTypingTimeoutsRef.current[conversationId];
      }, 5000);
    },
    [getTenantChat]
  );

  const handleTypingStop = useCallback(
    ({ conversationId }: { conversationId: string }) => {
      if (!getTenantChat(conversationId)) return;
      if (remoteTypingTimeoutsRef.current[conversationId]) {
        clearTimeout(remoteTypingTimeoutsRef.current[conversationId]);
        delete remoteTypingTimeoutsRef.current[conversationId];
      }
      setRemoteTyping((prev) => ({ ...prev, [conversationId]: false }));
    },
    [getTenantChat]
  );

  const handleConversationRead = useCallback(
    ({ conversationId }: { conversationId: string }) => {
      if (!getTenantChat(conversationId)) return;
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === conversationId && isTenantAllowed(chat.tenantId)
            ? { ...chat, unreadCount: 0 }
            : chat
        )
      );
    },
    [getTenantChat, isTenantAllowed]
  );

  const handleConversationUpdated = useCallback(
    (conv: {
      id: string;
      lastMessage?: string;
      lastMessageAt?: string;
      status?: string;
      assignedToId?: string | null;
      reminder?: string | null;
      tenantId?: string | null;
    }) => {
      if (conv.tenantId && !isTenantAllowed(conv.tenantId)) return;
      if (!getTenantChat(conv.id)) return;
      setChats((prev) =>
        sortByLastMessageAt(
          prev.map((chat) => {
            if (chat.id !== conv.id || !isTenantAllowed(chat.tenantId)) return chat;
            return {
              ...chat,
              lastMessage: conv.lastMessage ?? chat.lastMessage,
              lastMessageAt: conv.lastMessageAt ?? chat.lastMessageAt,
              ...(conv.status !== undefined && { status: mapConvStatus(conv.status) }),
              ...(conv.assignedToId !== undefined && { assignedToId: conv.assignedToId }),
              ...(conv.reminder !== undefined && { reminder: conv.reminder }),
            };
          })
        )
      );
    },
    [getTenantChat, isTenantAllowed]
  );

  const handleConversationDeleted = useCallback(
    ({ id, tenantId }: { id: string; tenantId?: string | null }) => {
      if (tenantId && !isTenantAllowed(tenantId)) return;
      if (!getTenantChat(id)) return;
      const wasSelected = selectedChatIdRef.current === id;
      setChats((prev) => prev.filter((c) => c.id !== id));

      if (wasSelected) {
        const current = chatsRef.current;
        const idx = current.findIndex((c) => c.id === id);
        const remaining = current.filter((c) => c.id !== id && isTenantAllowed(c.tenantId));
        const next = remaining[idx] ?? remaining[Math.max(0, idx - 1)] ?? null;

        if (next) {
          tenantIdRef.current = next.tenantId;
          selectChat(next.id);
        } else {
          setSelectedChatId(null);
          selectedChatIdRef.current = null;
        }
      }
    },
    [getTenantChat, isTenantAllowed, selectChat]
  );

  const handleConversationCreated = useCallback(
    (conv: ConversationDto) => {
      if (!isTenantAllowed(conv.tenantId)) return;
      setChats((prev) => {
        if (prev.some((c) => c.id === conv.id)) return prev;
        const chat = mapConversationToChat(conv, []);
        apiOffsets.current[conv.id] = 0;
        return sortByLastMessageAt([...prev, chat]);
      });
      setHasMoreMessages((prev) => ({ ...prev, [conv.id]: false }));
    },
    [isTenantAllowed]
  );

  useEffect(() => {
    if (!isEnabled) return;
    const socket = getAuthedSocket();
    if (!socket) return;

    socket.on("message.created", handleMessageCreated);
    socket.on("message.updated", handleMessageUpdated);
    socket.on("conversation.created", handleConversationCreated);
    socket.on("conversation.updated", handleConversationUpdated);
    socket.on("conversation.deleted", handleConversationDeleted);
    socket.on("typing.start", handleTypingStart);
    socket.on("typing.stop", handleTypingStop);
    socket.on("conversation.read", handleConversationRead);

    return () => {
      socket.off("message.created", handleMessageCreated);
      socket.off("message.updated", handleMessageUpdated);
      socket.off("conversation.created", handleConversationCreated);
      socket.off("conversation.updated", handleConversationUpdated);
      socket.off("conversation.deleted", handleConversationDeleted);
      socket.off("typing.start", handleTypingStart);
      socket.off("typing.stop", handleTypingStop);
      socket.off("conversation.read", handleConversationRead);
    };
  }, [getAuthedSocket, handleMessageCreated, handleMessageUpdated, handleConversationCreated, handleConversationUpdated, handleConversationDeleted, handleTypingStart, handleTypingStop, handleConversationRead, isEnabled]);

  // Keep chatsRef always current for socket handlers.
  chatsRef.current = chats;

  // =======================
  // CURRENT CHAT
  // =======================

  const currentChat = chats.find((chat) => chat.id === selectedChatId) ?? null;
  const currentChatHasMore = selectedChatId
    ? (hasMoreMessages[selectedChatId] ?? false)
    : false;

  return {
    chats,
    currentChat,
    selectedChatId,
    isTyping: remoteTyping[selectedChatId ?? ""] ?? false,
    isSending,
    isLoading,
    isLoadingMore,
    error,
    selectChat,
    setSelectedChatId,
    loadChats,
    sendMessage,
    retryMessage,
    loadMoreMessages,
    currentChatHasMore,
    currentDraft: selectedChatId ? (draftsRef.current[selectedChatId] ?? "") : "",
    saveDraft,
    emitTyping,
    changeConversationStatus,
    assignConversation,
    loadDemoData,
    resetChats,
    deleteChat,
    createConversation,
    socketStatus,
  };
};
