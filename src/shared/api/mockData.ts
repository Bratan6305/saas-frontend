import type { Chats } from "./chatApi";

export const chatsMock: Chats = [
  {
    id: "1",
    title: "John Doe",
    messages: [
      {
        id: "1",
        text: "Hello",
        isMine: false,
        status: "sent",
        createdAt: new Date().toISOString(),
      },
      {
        id: "2",
        text: "Hi!",
        isMine: true,
        status: "sent",
        createdAt: new Date().toISOString(),
      },
    ],
    status: "NEW",
  },
  {
    id: "2",
    title: "Support",
    messages: [
      {
        id: "3",
        text: "How can I help you?",
        isMine: false,
        status: "sent",
        createdAt: new Date().toISOString(),
      },
    ],
    status: "NEW",
  },
  {
    id: "3",
    title: "Client #1",
    messages: [
      {
        id: "4",
        text: "Send invoice",
        isMine: false,
        status: "sent",
        createdAt: new Date().toISOString(),
      },
    ],
    status: "NEW",
  },
];