export type MessageDirection = "INBOUND" | "OUTBOUND";

export type MessageStatus =
  | "RECEIVED"
  | "PROCESSING"
  | "PROCESSED"
  | "FAILED";

export type Message = {
  id: string;
  conversationId: string;
  text: string;
  direction: MessageDirection;
  status: MessageStatus;
  createdAt: string;
};