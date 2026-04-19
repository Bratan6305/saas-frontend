"use client";

import { useEffect } from "react";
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
  loadChats,
  sendMessage,
  retryMessage, 
  isTyping,
  isLoading,
  isSending,
} = useChat();

  useEffect(() => {
    loadChats();
  }, []);

  return (
    <div className="flex h-screen">
      <Sidebar
        chats={chats}
        selectedChatId={selectedChatId}   
        onSelectChat={(chat) => setSelectedChatId(chat.id)}
        />

      <Main
        selectedChat={currentChat || null}
        messages={currentChat?.messages || []}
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