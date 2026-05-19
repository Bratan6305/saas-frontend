"use client";

import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import type { Chat, Message } from "@/shared/api/chatApi";
import { initials } from "@/entities/chat/ChatItem";
import { useTranslation } from "@/i18n";
import { useTemplates } from "@/shared/hooks/useTemplates";
import { interpolate, type InterpolationContext } from "@/shared/api/templatesApi";

const STATUS_COLOR: Record<string, string> = {
  OPEN: "text-green-400",
  PENDING: "text-yellow-400",
  CLOSED: "text-gray-500",
  NEW: "text-blue-400",
};

const toDateKey = (iso: string) =>
  new Date(iso).toLocaleDateString("en", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

const formatDateLabel = (iso: string): string => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
};

type MessageGroup = {
  dateKey: string;
  dateLabel: string;
  senderGroups: {
    isMine: boolean;
    messages: Message[];
  }[];
};

const groupMessages = (messages: Message[]): MessageGroup[] => {
  const byDate: MessageGroup[] = [];

  for (const msg of messages) {
    const dateKey = toDateKey(msg.createdAt);
    let dateGroup = byDate.find((g) => g.dateKey === dateKey);

    if (!dateGroup) {
      dateGroup = { dateKey, dateLabel: formatDateLabel(msg.createdAt), senderGroups: [] };
      byDate.push(dateGroup);
    }

    const lastSender = dateGroup.senderGroups.at(-1);
    if (lastSender && lastSender.isMine === msg.isMine) {
      lastSender.messages.push(msg);
    } else {
      dateGroup.senderGroups.push({ isMine: msg.isMine, messages: [msg] });
    }
  }

  return byDate;
};

type MainProps = {
  selectedChat: Chat | null;
  messages: Message[];
  onSendMessage: (text: string) => void;
  isTyping: boolean;
  retryMessage: (msg: Message) => void;
  isLoading: boolean;
  isSending: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  draft: string;
  onDraftChange: (chatId: string, text: string) => void;
  onTypingChange: (chatId: string, isTyping: boolean) => void;
  reminder?: string | null;
  isReadOnly?: boolean;
};

export const Main = ({
  selectedChat,
  messages,
  onSendMessage,
  isTyping,
  retryMessage,
  isLoading,
  isSending,
  hasMore,
  isLoadingMore,
  onLoadMore,
  draft,
  onDraftChange,
  onTypingChange,
  reminder,
  isReadOnly = false,
}: MainProps) => {
  const { t } = useTranslation();
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevFirstIdRef = useRef<string | undefined>(undefined);
  const savedScrollRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const lastSelectedChatIdRef = useRef<string | null>(null);
  const selectedChatId = selectedChat?.id ?? null;

  // Template picker
  const { templates } = useTemplates();
  const [showPicker, setShowPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const pickerSearchRef = useRef<HTMLInputElement | null>(null);

  // Close picker on outside click
  useEffect(() => {
    if (!showPicker) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPicker(false);
        setPickerSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showPicker]);

  // Focus picker search when it opens
  useEffect(() => {
    if (showPicker) {
      setTimeout(() => pickerSearchRef.current?.focus(), 0);
    }
  }, [showPicker]);

  const filteredTemplates = useMemo(() => {
    const q = pickerSearch.toLowerCase();
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.content.toLowerCase().includes(q),
    );
  }, [templates, pickerSearch]);

  const handleInsertTemplate = (content: string) => {
    const now = new Date();
    const ctx: InterpolationContext = {
      name: selectedChat?.title ?? "",
      date: now.toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" }),
      time: now.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }),
    };
    const interpolated = interpolate(content, ctx);
    setInput(interpolated);
    if (selectedChat) {
      onDraftChange(selectedChat.id, interpolated);
      onTypingChange(selectedChat.id, interpolated.length > 0);
    }
    setShowPicker(false);
    setPickerSearch("");
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (lastSelectedChatIdRef.current === selectedChatId) return;
    lastSelectedChatIdRef.current = selectedChatId;
    let alive = true;
    queueMicrotask(() => {
      if (alive) setInput(draft);
    });
    inputRef.current?.focus();
    return () => { alive = false; };
  }, [draft, selectedChatId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!selectedChatId) return;
    bottomRef.current?.scrollIntoView();
  }, [selectedChatId]);

  useLayoutEffect(() => {
    const firstId = messages[0]?.id;
    const el = containerRef.current;

    if (savedScrollRef.current !== null && el && prevFirstIdRef.current !== firstId) {
      const diff = el.scrollHeight - savedScrollRef.current.scrollHeight;
      el.scrollTop = savedScrollRef.current.scrollTop + diff;
      savedScrollRef.current = null;
    }

    prevFirstIdRef.current = firstId;
  }, [messages]);

  const grouped = useMemo(() => groupMessages(messages), [messages]);

  const handleLoadMore = () => {
    const el = containerRef.current;
    if (el) {
      savedScrollRef.current = { scrollHeight: el.scrollHeight, scrollTop: el.scrollTop };
    }
    onLoadMore();
  };

  const handleSend = () => {
    if (isSending || !input.trim()) return;
    if (selectedChat) {
      onDraftChange(selectedChat.id, "");
      onTypingChange(selectedChat.id, false);
    }
    onSendMessage(input.trim());
    setInput("");
    inputRef.current?.focus();
  };

  const statusLabel = (status: string): string => {
    const map: Record<string, string> = {
      OPEN: t("status.open"),
      PENDING: t("status.pending"),
      CLOSED: t("status.closed"),
      NEW: t("status.new"),
    };
    return map[status] ?? status;
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center text-[#444] text-sm">
        {t("common.loadingConversations")}
      </div>
    );
  }

  if (!selectedChat) {
    return (
      <div className="flex-1 flex flex-col bg-[#242424]">
        <div className="flex-1 flex items-center justify-center text-[#444]">
          <p className="text-sm">{t("chat.empty.hint")}</p>
        </div>
        <div className="px-3 py-3 border-t border-[#2d2d2d]">
          <div className="flex items-center gap-2 bg-[#1e1e1e] rounded-xl px-4 py-2.5 opacity-40">
            <input
              disabled
              placeholder={t("chat.empty.placeholder")}
              className="flex-1 bg-transparent text-sm text-white placeholder-[#555] outline-none cursor-not-allowed"
            />
            <span className="text-sm font-medium text-[#444]">{t("chat.send")}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-[#242424] min-w-0">
      {/* Header */}
      <div className="h-14 border-b border-[#2d2d2d] flex items-center px-4 gap-3 shrink-0">
        <div className="w-8 h-8 rounded-full bg-[#333] flex items-center justify-center text-sm font-semibold text-white select-none">
          {initials(selectedChat.title)}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate leading-tight">
            {selectedChat.title}
          </p>
          <p className={`text-xs ${STATUS_COLOR[selectedChat.status] ?? "text-gray-500"}`}>
            {statusLabel(selectedChat.status)}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div ref={containerRef} className="flex-1 overflow-y-auto px-4 py-3">
        {hasMore && (
          <div className="flex justify-center py-2">
            <button
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              className="text-xs text-[#555] hover:text-[#999] transition-colors disabled:opacity-40"
            >
              {isLoadingMore ? t("common.loading") : t("chat.loadEarlier")}
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-[#444] text-sm">
            {t("chat.noMessages")}
          </div>
        ) : (
          grouped.map((dateGroup) => (
            <div key={dateGroup.dateKey}>
              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-[#2d2d2d]" />
                <span className="text-[11px] text-[#444] shrink-0">{dateGroup.dateLabel}</span>
                <div className="flex-1 h-px bg-[#2d2d2d]" />
              </div>

              {dateGroup.senderGroups.map((senderGroup) => (
                <div
                  key={senderGroup.messages[0].id}
                  className={`flex flex-col mb-1 ${senderGroup.isMine ? "items-end" : "items-start"}`}
                >
                  {senderGroup.messages.map((msg, msgIdx) => {
                    const isFirst = msgIdx === 0;
                    const isLast = msgIdx === senderGroup.messages.length - 1;

                    const bubbleRadius = senderGroup.isMine
                      ? [
                          isFirst ? "rounded-t-2xl" : "rounded-t-md",
                          isLast ? "rounded-bl-2xl rounded-br-sm" : "rounded-b-md",
                        ].join(" ")
                      : [
                          isFirst ? "rounded-t-2xl" : "rounded-t-md",
                          isLast ? "rounded-br-2xl rounded-bl-sm" : "rounded-b-md",
                        ].join(" ");

                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[65%] px-3 py-2 text-sm mt-0.5 ${bubbleRadius} ${
                          senderGroup.isMine
                            ? "bg-blue-600 text-white"
                            : "bg-[#333] text-white"
                        } ${
                          msg.status === "failed"
                            ? "cursor-pointer ring-1 ring-red-500 opacity-80"
                            : ""
                        }`}
                        onClick={() => msg.status === "failed" && retryMessage(msg)}
                      >
                        <p className="leading-relaxed break-words">{msg.text}</p>

                        {isLast && (
                          <div
                            className={`flex items-center gap-1 mt-0.5 ${
                              senderGroup.isMine ? "justify-end" : "justify-start"
                            }`}
                          >
                            <span className="text-[11px] opacity-50">
                              {new Date(msg.createdAt).toLocaleTimeString("en", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            {senderGroup.isMine && (
                              <span className="text-[11px] opacity-50">
                                {msg.status === "sending" && "·"}
                                {msg.status === "sent" && "✓"}
                                {msg.status === "failed" && "✕"}
                              </span>
                            )}
                          </div>
                        )}

                        {msg.status === "failed" && (
                          <p className="text-[11px] text-red-300 mt-0.5">
                            {t("chat.message.failedRetry")}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ))
        )}

        {isTyping && (
          <div className="flex justify-start pt-1">
            <div className="bg-[#333] px-3 py-2 rounded-2xl rounded-bl-sm inline-flex gap-1 items-center">
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Idle reminder banner */}
      {reminder && (
        <div className="px-4 py-2 border-t border-yellow-600/30 bg-yellow-600/10 flex items-center gap-2 shrink-0">
          <span className="text-yellow-500 text-xs">⏰</span>
          <span className="text-yellow-400 text-xs">{reminder}</span>
        </div>
      )}

      {/* Input */}
      <div className="px-3 py-3 border-t border-[#2d2d2d]">
        {isReadOnly ? (
          <div className="flex items-center justify-center gap-2 bg-[#1a1a1a] rounded-xl px-4 py-2.5 border border-[#2a2a2a]">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
            <span className="text-xs text-[#555]">Read-only · write access disabled during support inspection</span>
          </div>
        ) : (
          <div ref={pickerRef} className="relative">
            {/* Template picker popover */}
            {showPicker && (
              <div className="absolute bottom-full left-0 right-0 mb-1 bg-[#1e1e1e] border border-[#2d2d2d] rounded-xl shadow-2xl overflow-hidden z-20">
                <div className="px-3 py-2 border-b border-[#2a2a2a]">
                  <input
                    ref={pickerSearchRef}
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder={t("template.picker.search")}
                    className="w-full bg-transparent text-xs text-white placeholder-[#444] outline-none"
                  />
                </div>
                <div className="max-h-52 overflow-y-auto">
                  {filteredTemplates.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-[#444] italic">
                      {templates.length === 0 ? t("template.picker.empty") : t("template.picker.noMatch")}
                    </p>
                  ) : (
                    filteredTemplates.map((tmpl) => (
                      <button
                        key={tmpl.id}
                        onMouseDown={(e) => { e.preventDefault(); handleInsertTemplate(tmpl.content); }}
                        className="w-full text-left px-3 py-2.5 hover:bg-[#2a2a2a] transition-colors border-b border-[#242424] last:border-0"
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-xs font-medium text-[#ccc] truncate">{tmpl.name}</span>
                          <span className="text-[10px] text-[#444] shrink-0 bg-[#2a2a2a] px-1.5 py-0.5 rounded">
                            {tmpl.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#555] truncate leading-relaxed">
                          {tmpl.content}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 bg-[#1e1e1e] rounded-xl px-3 py-2.5">
              {/* Template button — always visible when chat is writable */}
              {selectedChat.status !== "CLOSED" && (
                <button
                  onClick={() => {
                    setShowPicker((v) => !v);
                    setPickerSearch("");
                  }}
                  title={t("template.picker.open")}
                  className={`shrink-0 transition-colors leading-none ${
                    showPicker
                      ? "text-blue-400 hover:text-blue-300"
                      : "text-[#555] hover:text-[#999]"
                  }`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="15" height="15">
                    <path fillRule="evenodd" d="M4.5 2A1.5 1.5 0 0 0 3 3.5v13A1.5 1.5 0 0 0 4.5 18h11a1.5 1.5 0 0 0 1.5-1.5V7.621a1.5 1.5 0 0 0-.44-1.06l-4.12-4.122A1.5 1.5 0 0 0 11.378 2H4.5ZM10 8a.75.75 0 0 1 .75.75v1.5h1.5a.75.75 0 0 1 0 1.5h-1.5v1.5a.75.75 0 0 1-1.5 0v-1.5h-1.5a.75.75 0 0 1 0-1.5h1.5v-1.5A.75.75 0 0 1 10 8Z" clipRule="evenodd" />
                  </svg>
                </button>
              )}
              <input
                ref={inputRef}
                disabled={isSending || selectedChat.status === "CLOSED"}
                value={input}
                onChange={(e) => {
                  const val = e.target.value;
                  setInput(val);
                  if (selectedChat) {
                    onDraftChange(selectedChat.id, val);
                    onTypingChange(selectedChat.id, val.length > 0);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                  if (e.key === "Escape" && showPicker) {
                    setShowPicker(false);
                    setPickerSearch("");
                  }
                }}
                placeholder={
                  selectedChat.status === "CLOSED"
                    ? t("chat.input.closed")
                    : isSending
                    ? t("chat.input.sending")
                    : t("chat.input.placeholder")
                }
                className="flex-1 bg-transparent text-sm text-white placeholder-[#555] outline-none"
              />
              <button
                onClick={handleSend}
                disabled={isSending || !input.trim() || selectedChat.status === "CLOSED"}
                className={`text-sm font-medium transition-colors shrink-0 ${
                  isSending || !input.trim() || selectedChat.status === "CLOSED"
                    ? "text-[#444] cursor-not-allowed"
                    : "text-blue-400 hover:text-blue-300"
                }`}
              >
                {t("chat.send")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
