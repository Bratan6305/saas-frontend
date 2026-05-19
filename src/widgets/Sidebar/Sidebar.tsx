"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { ChatItem } from "@/entities/chat/ChatItem";
import type { Chat } from "@/shared/api/chatApi";
import { getTeamMembersApi, type TeamMember } from "@/shared/api/authApi";
import { bulkActionApi } from "@/shared/api/chatApiDomain";
import { useTranslation } from "@/i18n";

type FilterKey = "ALL" | "ASSIGNED" | "UNASSIGNED" | "CLOSED";

const STATUS_PRIORITY: Record<string, number> = {
  OPEN: 0,
  PENDING: 1,
  CLOSED: 3,
};

const applyFilter = (chats: Chat[], filter: FilterKey, currentUserId?: string): Chat[] => {
  switch (filter) {
    case "ASSIGNED":
      return chats.filter((c) => currentUserId
        ? c.assignedToId === currentUserId
        : !!c.assignedToId
      );
    case "UNASSIGNED":
      return chats.filter((c) => !c.assignedToId && c.status !== "CLOSED");
    case "CLOSED":
      return chats.filter((c) => c.status === "CLOSED");
    default:
      return chats;
  }
};

type SidebarProps = {
  chats: Chat[];
  selectedChatId: string | null;
  onSelectChat: (chat: Chat) => void;
  isLoading: boolean;
  onLoadDemoData: () => void;
  onDeleteChat: (chatId: string) => void;
  onConnectChannel: () => void;
  onCreateConversation: (contactName: string) => void;
  currentUserId?: string;
};

export const Sidebar = ({
  chats,
  selectedChatId,
  onSelectChat,
  isLoading,
  onLoadDemoData,
  onDeleteChat,
  onConnectChannel,
  onCreateConversation,
  currentUserId,
}: SidebarProps) => {
  const { t } = useTranslation();
  const [activeFilter, setActiveFilter] = useState<FilterKey>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAssigneeId, setBulkAssigneeId] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    getTeamMembersApi()
      .then((members) => { if (alive) setTeamMembers(members); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const isAdmin = teamMembers.find((m) => m.id === currentUserId)?.role === "admin";

  const resolveAssignee = (chat: Chat): string => {
    if (!chat.assignedToId || chat.assignedToId === currentUserId) return "";
    const m = teamMembers.find((x) => x.id === chat.assignedToId);
    return m?.name ?? `${chat.assignedToId.slice(0, 8)}…`;
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setBulkAssigneeId("");
  };

  const executeBulk = async (
    action: "assign" | "unassign" | "close" | "open",
    assigneeId?: string,
  ) => {
    if (selectedIds.size === 0 || bulkLoading) return;
    setBulkLoading(true);
    try {
      await bulkActionApi(
        [...selectedIds],
        action,
        assigneeId ? { assigneeId } : undefined,
      );
      clearSelection();
    } catch { /* realtime socket events update UI for processed items */ }
    finally { setBulkLoading(false); }
  };

  const FILTERS: { label: string; value: FilterKey }[] = [
    { label: t("sidebar.filters.all"), value: "ALL" },
    { label: t("sidebar.filters.assigned"), value: "ASSIGNED" },
    { label: t("sidebar.filters.unassigned"), value: "UNASSIGNED" },
    { label: t("sidebar.filters.closed"), value: "CLOSED" },
  ];

  const sortedChats = useMemo(() => {
    const filtered = applyFilter(chats, activeFilter, currentUserId);
    const searched = searchQuery.trim()
      ? filtered.filter((c) => {
          const q = searchQuery.toLowerCase();
          return (
            c.title.toLowerCase().includes(q) ||
            (c.lastMessage?.toLowerCase().includes(q) ?? false)
          );
        })
      : filtered;
    return [...searched].sort((a, b) => {
      const aHasUnread = (a.unreadCount ?? 0) > 0 ? 0 : 1;
      const bHasUnread = (b.unreadCount ?? 0) > 0 ? 0 : 1;
      if (aHasUnread !== bHasUnread) return aHasUnread - bHasUnread;
      const aPriority = STATUS_PRIORITY[a.status] ?? 4;
      const bPriority = STATUS_PRIORITY[b.status] ?? 4;
      if (aPriority !== bPriority) return aPriority - bPriority;
      const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [chats, activeFilter, currentUserId, searchQuery]);

  const totalUnread = useMemo(
    () => chats.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0),
    [chats],
  );

  const openNewForm = () => {
    setNewName("");
    setShowNewForm(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const submitNewChat = () => {
    const name = newName.trim();
    if (!name) return;
    onCreateConversation(name);
    setNewName("");
    setShowNewForm(false);
  };

  const cancelNewForm = () => {
    setNewName("");
    setShowNewForm(false);
  };

  return (
    <div className="w-[280px] bg-[#1a1a1a] text-white flex flex-col border-r border-[#2d2d2d] shrink-0">
      {/* Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#2d2d2d]">
        <div>
          <h1 className="text-sm font-semibold text-white">{t("sidebar.title")}</h1>
          <p className="text-[11px] text-[#555]">
            {chats.length} {t("sidebar.conversations")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {totalUnread > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-blue-500 text-white text-[11px] font-semibold flex items-center justify-center">
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
          <button
            onClick={openNewForm}
            title={t("sidebar.actions.newChat")}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors text-lg font-light leading-none"
          >
            +
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-3 pt-2 pb-1 border-b border-[#2d2d2d]">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t("sidebar.search.placeholder")}
          className="w-full bg-[#242424] border border-[#2d2d2d] rounded-md px-2.5 py-1.5 text-xs text-[#aaa] placeholder-[#444] outline-none focus:border-[#444] transition-colors"
        />
      </div>

      {/* New conversation inline form */}
      {showNewForm && (
        <div className="px-3 py-2 border-b border-[#2d2d2d] flex gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitNewChat();
              if (e.key === "Escape") cancelNewForm();
            }}
            placeholder={t("sidebar.newChat.placeholder")}
            className="flex-1 bg-[#242424] border border-[#3a3a3a] rounded-md px-2 py-1 text-xs text-white placeholder-[#555] outline-none focus:border-blue-500 transition-colors"
          />
          <button
            onClick={submitNewChat}
            disabled={!newName.trim() || isLoading}
            className="text-[11px] px-2 py-1 rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t("sidebar.newChat.create")}
          </button>
          <button
            onClick={cancelNewForm}
            className="text-[11px] px-2 py-1 rounded-md text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="px-3 py-2 flex gap-1 flex-wrap border-b border-[#2d2d2d]">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setActiveFilter(f.value)}
            className={`text-xs px-2.5 py-1 rounded-full transition-colors ${
              activeFilter === f.value
                ? "bg-blue-600 text-white"
                : "text-[#666] hover:text-white hover:bg-[#2a2a2a]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Bulk action panel — visible when at least one chat is selected */}
      {selectedIds.size > 0 && (
        <div className="px-2.5 pt-1.5 pb-2 border-b border-[#2d2d2d]">
          <div className="rounded-lg border border-[#2a3a55] bg-[#151e2e] px-3 py-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-blue-400">
              {selectedIds.size} {t("sidebar.bulk.selected")}
            </span>
            <button
              onClick={clearSelection}
              className="text-[10px] text-[#555] hover:text-white transition-colors"
            >
              {t("sidebar.bulk.clear")}
            </button>
          </div>

          {/* Status actions */}
          <div className="flex gap-1">
            <button
              onClick={() => void executeBulk("open")}
              disabled={bulkLoading}
              className="text-[11px] px-2 py-1 rounded bg-[#2a2a2a] text-[#888] hover:text-green-400 disabled:opacity-40 transition-colors"
            >
              {t("sidebar.bulk.open")}
            </button>
            <button
              onClick={() => void executeBulk("close")}
              disabled={bulkLoading}
              className="text-[11px] px-2 py-1 rounded bg-[#2a2a2a] text-[#888] hover:text-gray-300 disabled:opacity-40 transition-colors"
            >
              {t("sidebar.bulk.close")}
            </button>
            <button
              onClick={() => void executeBulk("unassign")}
              disabled={bulkLoading}
              className="text-[11px] px-2 py-1 rounded bg-[#2a2a2a] text-[#888] hover:text-yellow-400 disabled:opacity-40 transition-colors"
            >
              {t("sidebar.bulk.unassign")}
            </button>
          </div>

          {/* Assign action */}
          {isAdmin ? (
            <div className="flex gap-1">
              <select
                value={bulkAssigneeId}
                onChange={(e) => setBulkAssigneeId(e.target.value)}
                className="flex-1 bg-[#242424] border border-[#2d2d2d] rounded px-1.5 py-1 text-[11px] text-[#888] outline-none focus:border-[#444] transition-colors"
              >
                <option value="">{t("sidebar.bulk.assignTo")}</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === currentUserId ? `${m.name} (${t("panel.you")})` : m.name}
                  </option>
                ))}
              </select>
              <button
                onClick={() => bulkAssigneeId && void executeBulk("assign", bulkAssigneeId)}
                disabled={!bulkAssigneeId || bulkLoading}
                className="text-[11px] px-2 py-1 rounded bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {bulkLoading ? "…" : t("sidebar.bulk.assign")}
              </button>
            </div>
          ) : (
            <button
              onClick={() => currentUserId && void executeBulk("assign", currentUserId)}
              disabled={bulkLoading || !currentUserId}
              className="w-full text-[11px] py-1 rounded bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 transition-colors"
            >
              {bulkLoading ? "…" : t("sidebar.bulk.claim")}
            </button>
          )}
          </div>{/* end card */}
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 px-6 py-10 text-center">
            <div className="w-10 h-10 rounded-full bg-[#2a2a2a] flex items-center justify-center text-lg">
              💬
            </div>
            <p className="text-sm font-medium text-[#888]">{t("inbox.empty.title")}</p>
            <p className="text-[11px] text-[#444] leading-relaxed">
              {t("inbox.empty.description")}
            </p>
            <div className="flex flex-col gap-2 w-full mt-1">
              {/* Priority: Connect > New > Demo */}
              <button
                onClick={onConnectChannel}
                className="w-full text-xs py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
              >
                {t("inbox.actions.connect")}
              </button>
              <button
                onClick={openNewForm}
                className="w-full text-xs py-2 rounded-lg border border-[#2d2d2d] text-[#888] hover:text-white hover:border-[#444] transition-colors"
              >
                {t("sidebar.actions.newChat")}
              </button>
              {isAdmin && (
                <button
                  onClick={onLoadDemoData}
                  disabled={isLoading}
                  className="w-full text-xs py-2 rounded-lg text-[#555] hover:text-[#888] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? t("common.loading") : t("inbox.actions.loadDemo")}
                </button>
              )}
            </div>
          </div>
        ) : sortedChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-[#444]">
            <p className="text-sm">
              {searchQuery ? t("sidebar.noSearchResults") : t("sidebar.noMatch")}
            </p>
          </div>
        ) : (
          sortedChats.map((chat) => (
            <ChatItem
              key={chat.id}
              chat={chat}
              isActive={selectedChatId === chat.id}
              onClick={() => onSelectChat(chat)}
              onDelete={isAdmin ? () => onDeleteChat(chat.id) : undefined}
              currentUserId={currentUserId}
              assigneeLabel={resolveAssignee(chat)}
              isSelected={selectedIds.has(chat.id)}
              selectionMode={selectedIds.size > 0}
              onToggleSelect={() => toggleSelect(chat.id)}
            />
          ))
        )}
      </div>

    </div>
  );
};
