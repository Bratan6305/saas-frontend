import type { ConversationDto, MessageDto } from "@/shared/api/chatApiDomain";
import type { Chat, Message } from "@/shared/api/chatApi";

const mapStatus = (status: MessageDto["status"]): Message["status"] => {
  switch (status.toUpperCase()) {
    case "RECEIVED":
    case "PROCESSING":
      return "sending";
    case "PROCESSED":
    case "EXECUTED":
    case "SENT":
      return "sent";
    case "FAILED":
      return "failed";
    default:
      return "sent";
  }
};

export const mapMessageToUI = (msg: MessageDto): Message => ({
  id: msg.id,
  text: msg.text,
  isMine: msg.direction === "OUTBOUND",
  status: mapStatus(msg.status),
  createdAt: msg.createdAt,
  conversationId: msg.conversationId,
});

export const mapConvStatus = (s: string): Chat["status"] => {
  const normalized = s.trim().toLowerCase();
  if (normalized === "open" || normalized === "active") return "OPEN";
  if (normalized === "pending" || normalized === "waiting" || normalized === "wait") return "PENDING";
  if (normalized === "resolved" || normalized === "closed" || normalized === "done") return "CLOSED";
  return "OPEN";
};

export const mapConversationToChat = (
  conversation: ConversationDto,
  messages: MessageDto[]
): Chat => {
  const uiMessages = messages.map(mapMessageToUI);
  const lastMsg = uiMessages.at(-1);

  return {
    id: conversation.id,
    title: conversation.contactName ?? `#${conversation.id.slice(0, 8)}`,
    messages: uiMessages,
    status: mapConvStatus(conversation.status),
    tenantId: conversation.tenantId,
    contactId: conversation.contactId,
    assignedToId: conversation.assignedToId,
    lastMessageAt: conversation.lastMessageAt,
    lastMessage: lastMsg?.text,
    unreadCount: 0,
    isDemo: conversation.isDemo ?? false,
    channel: conversation.channel ?? 'manual',
    telegramChannelId: conversation.telegramChannelId ?? null,
  };
};
