"use client";

import { useState, useEffect, useRef } from "react";
import type { Chat, Message } from "@/shared/api/chatApi";

type MainProps = {
  selectedChat: Chat | null;
  messages: Message[];
  onSendMessage: (text: string) => void;
  isTyping: boolean;
  retryMessage: (msg: Message) => void;
  isLoading: boolean;
  isSending: boolean;
};

export const Main = ({
  selectedChat,
  messages,
  onSendMessage,
  isTyping,
  retryMessage,
  isLoading,
  isSending,
}: MainProps) => {
  const [input, setInput] = useState("");

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // ✅ умный автоскролл
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isNearBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight < 100;

    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  // ✅ send handler
  const handleSend = () => {
    if (isSending) return;
    if (!input.trim()) return;

    onSendMessage(input);
    setInput("");
    inputRef.current?.focus();
  };

  // ✅ loading state
  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-400">
        Loading chats...
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[#2a2a2a] text-white p-4 flex flex-col">
      {selectedChat ? (
        <>
          <h2 className="text-xl font-bold">
            {selectedChat.title}
          </h2>

          <div
            ref={containerRef}
            className="mt-4 space-y-2 flex-1 overflow-auto"
          >
            {messages.length === 0 ? (
              <div className="text-gray-500 text-center mt-10">
                No messages yet
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  onClick={() => {
                    if (msg.status === "failed") {
                      retryMessage(msg);
                    }
                  }}
                  className={`p-2 rounded max-w-[60%] transition ${
                    msg.isMine
                      ? "bg-blue-500 ml-auto text-white"
                      : "bg-gray-700"
                  } ${
                    msg.status === "failed"
                      ? "cursor-pointer hover:opacity-80 border border-red-500"
                      : ""
                  }`}
                >
                  {/* текст + время */}
                  <div className="flex justify-between items-end gap-2">
                    <span>{msg.text}</span>

                    <span className="text-xs text-gray-400">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  {/* статус */}
                  <div
                    className={`text-xs mt-1 ${
                      msg.status === "failed"
                        ? "text-red-400"
                        : "text-gray-400"
                    }`}
                  >
                    {msg.status === "sending" && "Sending..."}
                    {msg.status === "failed" &&
                      "Failed — click to retry"}
                  </div>
                </div>
              ))
            )}

            {isTyping && (
              <div className="text-gray-400 text-sm">
                typing...
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <div className="mt-4 flex gap-2">
            <input
              ref={inputRef}
              disabled={isSending}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSend();
                }
              }}placeholder={isSending ? "Sending..." : "Type a message..."}
              className="flex-1 p-2 rounded bg-[#1e1e1e] border border-[#333]"
            />

            <button
              onClick={handleSend}
              disabled={isSending}
              className={`px-4 rounded ${
                isSending
                  ? "bg-gray-500 cursor-not-allowed"
                  : "bg-blue-500"
              }`}
            >
              {isSending ? "Sending..." : "Send"}
            </button>
          </div>
        </>
      ) : (
        <div className="text-gray-500">
          Select a chat on the left
        </div>
      )}
    </div>
  );
};