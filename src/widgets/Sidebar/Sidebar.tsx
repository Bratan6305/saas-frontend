"use client";

import { useState } from "react";
import { ChatItem } from "@/entities/chat/ChatItem";
import type { Chat } from "@/shared/api/chatApi";

type FilterStatus = "ALL" | "NEW" | "ACTIVE" | "CLOSED";

type SidebarProps = {
  chats: Chat[];
  selectedChatId: string | null;
  onSelectChat: (chat: Chat) => void;
};

const FILTERS: { label: string; value: FilterStatus }[] = [
  { label: "All", value: "ALL" },
  { label: "New", value: "NEW" },
  { label: "Active", value: "ACTIVE" },
  { label: "Closed", value: "CLOSED" },
];

export const Sidebar = ({ chats, selectedChatId, onSelectChat }: SidebarProps) => {
  const [activeFilter, setActiveFilter] = useState<FilterStatus>("ALL");

  const filtered =
    activeFilter === "ALL"
      ? chats
      : chats.filter((c) => c.status === activeFilter);

  return (
    <div className="w-[250px] bg-[#1e1e1e] text-white flex flex-col">
      <div className="p-4 font-bold border-b border-[#333]">Chats</div>

      <div className="p-2 flex gap-2 border-b border-[#333]">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setActiveFilter(f.value)}
            className={`text-xs px-2 py-1 rounded ${
              activeFilter === f.value
                ? "bg-[#444] text-white"
                : "text-[#888] hover:text-white"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {filtered.map((chat) => {
          const lastMessage =
            Array.isArray(chat.messages) && chat.messages.length > 0
              ? chat.messages[chat.messages.length - 1].text
              : "";

          return (
            <ChatItem
              key={chat.id}
              name={chat.title || chat.id}
              lastMessage={lastMessage}
              status={chat.status}
              isActive={selectedChatId === chat.id}
              onClick={() => onSelectChat(chat)}
            />
          );
        })}
      </div>
    </div>
  );
};
