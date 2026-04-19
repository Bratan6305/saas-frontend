export type ConversationStatus =
  | "NEW"
  | "ACTIVE"
  | "WAITING"
  | "CLOSED";

export type Conversation = {
  id: string;
  status: ConversationStatus;
  contactId: string;
};