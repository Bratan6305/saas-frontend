import type { ConversationDto, MessageDto } from "@/shared/api/chatApi";
import type { Chat, Message } from "@/shared/api/chatApi";

// =======================
// 🔁 MESSAGE ADAPTER
// =======================

export const mapMessageToUI = (msg: MessageDto): Message => {
  return {
    id: msg.id,
    text: msg.text,
    isMine: msg.direction === "OUTBOUND",
    status:
      msg.status === "FAILED"
        ? "failed"
        : msg.status === "PROCESSING"
        ? "sending"
        : "sent",
     createdAt: msg.createdAt
  };
};

// =======================
// 🔁 CONVERSATION → CHAT
// =======================

export const mapConversationToChat = (
  conversation: ConversationDto,
  messages: MessageDto[]
): Chat => {
  return {
  id: conversation.id,
  title: "Conversation " + conversation.id,
  messages: messages.map(mapMessageToUI),

  // 👇 ДОБАВЬ
  status: conversation.status || "NEW",
};
};
