"use client";

import { ChatItem } from "@/entities/chat/ChatItem";
import { Chat } from "@/shared/api/chatApi";

type SidebarProps = {
  chats: Chat[];
  selectedChatId: string | null;
  onSelectChat: (chat: Chat) => void;
};

export const Sidebar = ({
  chats,
  selectedChatId,
  onSelectChat,
}: SidebarProps) => {

  return (
    <div className="w-[250px] bg-[#1e1e1e] text-white">
      <div className="p-4 font-bold border-b border-[#333]">
        Chats
      </div>

     <div className="p-2 flex gap-2 border-b border-[#333]">
     <button className="text-xs">All</button>
     <button className="text-xs">New</button>
     <button className="text-xs">Active</button>
     <button className="text-xs">Closed</button>
     </div>

      {chats.map((chat) => {
  const lastMessage =
    Array.isArray(chat.messages) && chat.messages.length > 0
      ? chat.messages[chat.messages.length - 1].text
      : "";

  return (
    <ChatItem
      key={chat.id}
      name={chat.id}
      lastMessage={lastMessage}
      status={chat.status}
      isActive={selectedChatId === chat.id}   
      onClick={() => onSelectChat(chat)}
    />
  );
})}
    </div>
  );
};