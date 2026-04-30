import type { MessageDto } from "@/shared/api/chatApiDomain";
import type { Chat, Message } from "@/shared/api/chatApi";

const mapStatus = (status: MessageDto["status"]): Message["status"] => {
  switch (status) {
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
});

const mapConvStatus = (s: string): Chat["status"] => {
  if (s === "active" || s === "open") return "ACTIVE";
  if (s === "pending") return "WAITING";
  if (s === "resolved" || s === "closed") return "CLOSED";
  return "NEW";
};

export const mapConversationToChat = (
  conversation: { id: string; status: string; contactId?: string },
  messages: MessageDto[]
): Chat => ({
  id: conversation.id,
  title: `Conversation ${conversation.id}`,
  messages: messages.map(mapMessageToUI),
  status: mapConvStatus(conversation.status),
});
