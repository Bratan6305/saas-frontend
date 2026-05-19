"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/widgets/Sidebar/Sidebar";
import { Main } from "@/widgets/Main/Main";
import { RightPanel } from "@/widgets/RightPanel/RightPanel";
import { LeftNav } from "@/widgets/LeftNav/LeftNav";
import { useChat } from "@/shared/hooks/useChat";
import {
  getStoredAuth,
  getStoredImpersonation,
  type AuthState,
  type ImpersonationSession,
} from "@/shared/api/authApi";
import { useTranslation } from "@/i18n";

export default function Page() {
  const router = useRouter();
  const { t } = useTranslation();
  const [authReady, setAuthReady] = useState(false);
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [impersonation, setImpersonation] = useState<ImpersonationSession | null>(null);

  useEffect(() => {
    const syncAuth = () => {
      const imp = getStoredImpersonation();
      setImpersonation(imp);

      const nextAuth = getStoredAuth();
      setAuthState(nextAuth);
      setAuthReady(true);

      if (!nextAuth) {
        router.replace("/login");
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === "auth") syncAuth();
    };

    // Update isReadOnly when impersonation starts/ends without triggering login redirect
    // (the banner owns navigation when session ends)
    const handleImpersonationChanged = () => {
      setImpersonation(getStoredImpersonation());
    };

    syncAuth();
    window.addEventListener("auth:changed", syncAuth);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("impersonation:changed", handleImpersonationChanged);

    return () => {
      window.removeEventListener("auth:changed", syncAuth);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("impersonation:changed", handleImpersonationChanged);
    };
  }, [router]);

  const {
    chats,
    currentChat,
    selectedChatId,
    selectChat,
    sendMessage,
    retryMessage,
    isTyping,
    isLoading,
    isSending,
    isLoadingMore,
    error,
    loadChats,
    loadDemoData,
    loadMoreMessages,
    currentChatHasMore,
    currentDraft,
    saveDraft,
    emitTyping,
    changeConversationStatus,
    assignConversation,
    deleteChat,
    createConversation,
    socketStatus,
  } = useChat(authReady ? authState : null);

  if (!authReady || !authState) {
    return <div className="h-screen bg-[#141414]" />;
  }

  const isReadOnly = Boolean(impersonation);

  return (
    <div className={`flex h-screen overflow-hidden ${isReadOnly ? "pt-10" : ""}`}>
      {error && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-red-600 text-white px-4 py-2 rounded shadow z-50 flex gap-3 items-center">
          <span>{error}</span>
          <button onClick={loadChats} className="underline text-sm">
            {t("inbox.error.retry")}
          </button>
        </div>
      )}

      {socketStatus === "reconnecting" && (
        <div className="fixed bottom-4 right-4 bg-yellow-600 text-white px-3 py-1.5 rounded-lg shadow-lg z-50 text-xs flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          {t("common.reconnecting")}
        </div>
      )}
      {socketStatus === "reconnected" && (
        <div className="fixed bottom-4 right-4 bg-green-600 text-white px-3 py-1.5 rounded-lg shadow-lg z-50 text-xs flex items-center gap-1.5">
          <span>✓</span>
          {t("common.reconnected")}
        </div>
      )}

      <LeftNav />

      <Sidebar
        chats={chats}
        selectedChatId={selectedChatId}
        onSelectChat={(chat) => selectChat(chat.id)}
        isLoading={isLoading}
        onLoadDemoData={isReadOnly ? () => {} : loadDemoData}
        onDeleteChat={isReadOnly ? () => {} : deleteChat}
        onConnectChannel={() => router.push("/settings")}
        onCreateConversation={isReadOnly ? () => {} : createConversation}
        currentUserId={authState.user.id}
      />

      <Main
        selectedChat={currentChat ?? null}
        messages={currentChat?.messages ?? []}
        onSendMessage={isReadOnly ? () => {} : sendMessage}
        isTyping={isTyping}
        retryMessage={isReadOnly ? () => {} : retryMessage}
        isLoading={isLoading}
        isSending={isSending}
        hasMore={currentChatHasMore}
        isLoadingMore={isLoadingMore}
        onLoadMore={loadMoreMessages}
        draft={currentDraft}
        onDraftChange={isReadOnly ? () => {} : saveDraft}
        onTypingChange={isReadOnly ? () => {} : emitTyping}
        reminder={currentChat?.reminder}
        isReadOnly={isReadOnly}
      />

      <RightPanel
        chat={currentChat}
        onStatusChange={isReadOnly ? () => {} : changeConversationStatus}
        onAssign={isReadOnly ? () => {} : assignConversation}
        isReadOnly={isReadOnly}
      />
    </div>
  );
}
