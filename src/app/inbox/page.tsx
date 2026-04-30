"use client";

import { Sidebar } from "@/widgets/Sidebar/Sidebar";
import { Main } from "@/widgets/Main/Main";
import { RightPanel } from "@/widgets/RightPanel/RightPanel";
import { useChat } from "@/shared/hooks/useChat";

export default function Page() {
  const {
    chats,
    currentChat,
    selectedChatId,
    setSelectedChatId,
    sendMessage,
    retryMessage,
    isTyping,
    isLoading,
    isSending,
    error,
    loadChats,
  } = useChat();

  return (
    <div className="flex h-screen">
      {error && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-red-600 text-white px-4 py-2 rounded shadow z-50 flex gap-3 items-center">
          <span>{error}</span>
          <button onClick={loadChats} className="underline text-sm">
            Retry
          </button>
        </div>
      )}

      <Sidebar
        chats={chats}
        selectedChatId={selectedChatId}
        onSelectChat={(chat) => setSelectedChatId(chat.id)}
      />

      <Main
        selectedChat={currentChat ?? null}
        messages={currentChat?.messages ?? []}
        onSendMessage={sendMessage}
        isTyping={isTyping}
        retryMessage={retryMessage}
        isLoading={isLoading}
        isSending={isSending}
      />

      <RightPanel />
    </div>
  );
}
