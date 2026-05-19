import { io, type Socket } from "socket.io-client";
import { getStoredAuth, clearAuth } from "./authApi";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

let socket: Socket | null = null;
let socketToken: string | null = null;
let serverRejected = false;

const resolveToken = (token?: string | null): string =>
  token ?? getStoredAuth()?.token ?? "";

export const resetSocket = (): void => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }
  socket = null;
  socketToken = null;
  serverRejected = false;
};

export const getSocket = (token?: string | null): Socket => {
  const nextToken = resolveToken(token);

  if (socket && socketToken !== nextToken) {
    resetSocket();
  }

  if (!socket) {
    serverRejected = false;
    socketToken = nextToken;
    socket = io(BASE_URL, {
      transports: ["websocket"],
      auth: { token: nextToken },
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      autoConnect: Boolean(nextToken),
    });

    socket.on("disconnect", (reason) => {
      // Server explicitly rejected this connection (deactivated user, invalid JWT).
      // Clear auth — the auth:changed listener below will call resetSocket().
      if (reason === "io server disconnect") {
        serverRejected = true;
        clearAuth();
      }
    });
  } else {
    socket.auth = { token: nextToken };
    // Don't reconnect if server explicitly rejected us — wait for token rotation
    if (nextToken && !socket.connected && !socket.active && !serverRejected) {
      socket.connect();
    }
  }

  return socket;
};

if (typeof window !== "undefined") {
  window.addEventListener("auth:changed", (event) => {
    const nextToken =
      event instanceof CustomEvent && event.detail && typeof event.detail.token === "string"
        ? event.detail.token
        : null;

    if (!nextToken || nextToken !== socketToken) {
      resetSocket();
    }
  });
}
