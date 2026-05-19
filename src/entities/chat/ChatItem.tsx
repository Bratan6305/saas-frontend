"use client";

import { memo } from "react";
import type { Chat } from "@/shared/api/chatApi";
import { useTranslation } from "@/i18n";
import { ChannelIcon } from "@/shared/ui/ChannelIcon";

const STATUS_DOT: Record<string, string> = {
  OPEN: "bg-green-500",
  PENDING: "bg-yellow-500",
  CLOSED: "bg-gray-600",
  NEW: "bg-blue-500",
};

const STATUS_TITLE: Record<string, string> = {
  OPEN: "Open — waiting for customer reply",
  PENDING: "Pending — waiting for agent reply",
  CLOSED: "Closed",
  NEW: "New — unhandled",
};

export const timeAgo = (iso?: string): string => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "yday";
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" });
};

export const initials = (name: string): string =>
  name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

type ChatItemProps = {
  chat: Chat;
  isActive: boolean;
  onClick: () => void;
  onDelete?: () => void;
  currentUserId?: string;
  assigneeLabel?: string;
  isSelected?: boolean;
  selectionMode?: boolean;
  onToggleSelect?: () => void;
};

const ChatItemBase = ({
  chat,
  isActive,
  onClick,
  onDelete,
  currentUserId,
  assigneeLabel,
  isSelected = false,
  selectionMode = false,
  onToggleSelect,
}: ChatItemProps) => {
  const { t } = useTranslation();
  const lastMsg = chat.messages.at(-1);

  const preview = (() => {
    const raw = lastMsg?.text ?? chat.lastMessage ?? "";
    const prefix = lastMsg?.isMine ? "You: " : "";
    const full = prefix + raw;
    return full.length > 44 ? full.slice(0, 44) + "…" : full;
  })();

  const timestamp = chat.lastMessageAt ?? lastMsg?.createdAt;
  const isAssignedToMe = !!currentUserId && chat.assignedToId === currentUserId;
  const showCheckbox = isSelected || selectionMode;

  return (
    <div
      className={`relative flex items-start gap-3 px-3 py-2.5 border-b border-[#2d2d2d] cursor-pointer transition-colors group ${
        isSelected ? "bg-blue-900/20" : isActive ? "bg-[#1e2840]" : "hover:bg-[#222]"
      }`}
      onClick={onClick}
    >
      {/* Dedicated checkbox column — only present when selectable, never overlaps avatar */}
      {onToggleSelect && (
        <div
          className={`shrink-0 flex items-center self-center transition-all ${
            showCheckbox ? "w-5 opacity-100" : "w-0 opacity-0 group-hover:w-5 group-hover:opacity-100"
          }`}
          onClick={(e) => { e.stopPropagation(); onToggleSelect(); }}
        >
          <div
            className={`w-[18px] h-[18px] rounded border-2 flex items-center justify-center transition-colors shrink-0 ${
              isSelected ? "bg-blue-600 border-blue-600" : "border-[#aaa]/70 bg-transparent"
            }`}
          >
            {isSelected && (
              <span className="text-white text-[10px] font-bold leading-none">✓</span>
            )}
          </div>
        </div>
      )}

      {/* Avatar */}
      <div className="relative shrink-0 mt-0.5">
        <div className="w-9 h-9 rounded-full bg-[#2d2d2d] flex items-center justify-center text-sm font-semibold text-white select-none">
          {initials(chat.title)}
        </div>
        {chat.channel && (
          <ChannelIcon
            channel={chat.channel}
            size="xs"
            className="absolute -bottom-0.5 -right-0.5 ring-2 ring-[#1a1a1a]"
          />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 pr-5">
        {/* Row 1: title + time */}
        <div className="flex items-baseline justify-between mb-0.5">
          <span
            className={`text-sm truncate ${
              isActive ? "text-white font-semibold" : "text-[#ddd] font-medium"
            }`}
          >
            {chat.title}
          </span>
          <span className="text-[11px] text-[#555] ml-2 shrink-0">
            {timeAgo(timestamp)}
          </span>
        </div>

        {/* Row 2: preview + badges */}
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs text-[#666] truncate">
            {preview || t("chat.noMessages")}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {chat.isDemo && (
              <span className="text-[9px] px-1 py-0.5 rounded bg-yellow-500/20 text-yellow-400 font-semibold tracking-wide leading-none">
                {t("chat.item.demo")}
              </span>
            )}
            {chat.unreadCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-blue-500 text-white text-[10px] font-semibold flex items-center justify-center leading-none">
                {chat.unreadCount > 99 ? "99+" : chat.unreadCount}
              </span>
            )}
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[chat.status] ?? "bg-gray-600"}`}
              title={STATUS_TITLE[chat.status] ?? chat.status}
            />
          </div>
        </div>

        {/* Row 3: assignee — hidden when assigned to current user (preview already shows "You:") */}
        {chat.assignedToId && !isAssignedToMe && (
          <div className="flex items-center gap-1 mt-0.5">
            <span className="text-[10px] text-[#555] truncate">
              {assigneeLabel || `${chat.assignedToId.slice(0, 8)}…`}
            </span>
          </div>
        )}
      </div>

      {/* Delete button */}
      {onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (window.confirm("Are you sure you want to delete this conversation?")) {
              onDelete();
            }
          }}
          title={t("chat.item.delete")}
          className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded flex items-center justify-center text-[#444] hover:text-red-400 hover:bg-[#2a2a2a] opacity-0 group-hover:opacity-100 transition-all"
        >
          ✕
        </button>
      )}
    </div>
  );
};

export const ChatItem = memo(ChatItemBase);
