const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  tenantId: string;
  role: "admin" | "agent";
};

export type AuthState = {
  token: string;
  user: AuthUser;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

// ── Impersonation session (sessionStorage — tab-isolated) ─────────────────

const IMPERSONATION_KEY = "impersonation-session";

export type ImpersonationSession = {
  token: string;
  expiresAt: string;
  workspace: { id: string; name: string };
  user: { id: string; name: string; email: string; role: string };
  returnUrl: string;
};

export const getStoredImpersonation = (): ImpersonationSession | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(IMPERSONATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ImpersonationSession;
    if (new Date(parsed.expiresAt) <= new Date()) {
      sessionStorage.removeItem(IMPERSONATION_KEY);
      return null;
    }
    return parsed;
  } catch {
    sessionStorage.removeItem(IMPERSONATION_KEY);
    return null;
  }
};

export const storeImpersonation = (session: ImpersonationSession): void => {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(IMPERSONATION_KEY, JSON.stringify(session));
  window.dispatchEvent(new CustomEvent("impersonation:changed", { detail: session }));
};

export const clearImpersonation = (): void => {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(IMPERSONATION_KEY);
  window.dispatchEvent(new CustomEvent("impersonation:changed", { detail: null }));
};

export const endImpersonationApi = async (token: string): Promise<void> => {
  try {
    await fetch(`${BASE_URL}/auth/impersonation/end`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    });
  } catch { /* best-effort — token expires in 30 min regardless */ }
};

const unwrapData = (value: unknown): unknown =>
  isRecord(value) && "data" in value ? value.data : value;

const normalizeUser = (value: unknown): AuthUser | null => {
  if (!isRecord(value)) return null;

  const id = typeof value.id === "string" ? value.id : "";
  const email = typeof value.email === "string" ? value.email : "";
  const tenantId = typeof value.tenantId === "string" ? value.tenantId : "";
  const name =
    typeof value.name === "string" && value.name.trim()
      ? value.name
      : email;
  const role = value.role === "admin" || value.role === "agent" ? value.role : "agent";

  if (!id || !email || !tenantId) return null;
  return { id, email, name, tenantId, role };
};

const normalizeAuthState = (value: unknown): AuthState | null => {
  const source = unwrapData(value);
  if (!isRecord(source)) return null;

  const token =
    typeof source.token === "string"
      ? source.token
      : typeof source.accessToken === "string"
      ? source.accessToken
      : "";
  const user = normalizeUser(source.user);

  if (!token || !user) return null;
  return { token, user };
};

const normalizeTeamMember = (value: unknown): TeamMember | null => {
  if (!isRecord(value)) return null;
  const id = typeof value.id === "string" ? value.id : "";
  const email = typeof value.email === "string" ? value.email : "";
  const name =
    typeof value.name === "string" && value.name.trim()
      ? value.name
      : email;
  const role = value.role === "admin" || value.role === "agent" ? value.role : "agent";
  const isActive = typeof value.isActive === "boolean" ? value.isActive : true;
  const assignedConversationsCount = typeof value.assignedConversationsCount === "number" ? value.assignedConversationsCount : 0;
  const lastSeenAt = typeof value.lastSeenAt === "string" ? value.lastSeenAt : null;
  if (!id || !email) return null;
  return { id, email, name, role, isActive, assignedConversationsCount, lastSeenAt };
};

const normalizeTeamMembers = (value: unknown): TeamMember[] => {
  const source = unwrapData(value);
  const list =
    Array.isArray(source)
      ? source
      : isRecord(source) && Array.isArray(source.users)
      ? source.users
      : [];

  return list
    .map(normalizeTeamMember)
    .filter((member): member is TeamMember => member !== null);
};

const normalizeTelegramChannel = (value: unknown): TelegramChannelInfo => {
  const source = isRecord(value) ? value : {};
  return {
    connected: Boolean(source.connected),
    botUsername: typeof source.botUsername === "string" ? source.botUsername : null,
    botName: typeof source.botName === "string" ? source.botName : null,
    webhookSet: Boolean(source.webhookSet),
  };
};

const normalizeChannelsData = (value: unknown): ChannelsData => {
  const source = unwrapData(value);
  const telegram = isRecord(source) ? source.telegram : undefined;
  return { telegram: normalizeTelegramChannel(telegram) };
};

const notifyAuthChanged = (state: AuthState | null): void => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AuthState | null>("auth:changed", { detail: state }));
};

export const getStoredAuth = (): AuthState | null => {
  if (typeof window === "undefined") return null;

  // Impersonation takes precedence — tab-isolated via sessionStorage
  const imp = getStoredImpersonation();
  if (imp) {
    return {
      token: imp.token,
      user: {
        id: imp.user.id,
        email: imp.user.email,
        name: imp.user.name,
        tenantId: imp.workspace.id,
        role: imp.user.role === "admin" ? "admin" : "agent",
      },
    };
  }

  try {
    const raw = localStorage.getItem("auth");
    if (!raw) return null;
    const parsed = normalizeAuthState(JSON.parse(raw));
    if (!parsed) {
      localStorage.removeItem("auth");
      return null;
    }
    return parsed;
  } catch {
    localStorage.removeItem("auth");
    return null;
  }
};

export const storeAuth = (state: AuthState): void => {
  localStorage.setItem("auth", JSON.stringify(state));
  notifyAuthChanged(state);
};

export const clearAuth = (): void => {
  if (typeof window === "undefined") return;
  localStorage.removeItem("auth");
  notifyAuthChanged(null);
};

export const authHeaders = (): Record<string, string> => {
  const auth = getStoredAuth();
  return auth
    ? { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" }
    : { "Content-Type": "application/json" };
};

export const apiFetch = async (input: string, init?: RequestInit): Promise<Response> => {
  const res = await fetch(input, init);
  if (res.status === 401) {
    const imp = getStoredImpersonation();
    if (imp) {
      // Impersonation token expired server-side — exit cleanly, restore platform session
      const returnUrl = imp.returnUrl ?? "/platform/dashboard";
      clearImpersonation();
      if (typeof window !== "undefined") window.location.replace(returnUrl);
    } else {
      clearAuth();
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.replace("/login");
      }
    }
    throw new Error("Session expired — please log in again");
  }
  return res;
};

export const login = async (email: string, password: string): Promise<AuthState> => {
  const res = await apiFetch(`${BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Login failed");
  }
  const data = normalizeAuthState(await res.json());
  if (!data) throw new Error("Invalid login response");
  storeAuth(data);
  return data;
};

export const register = async (
  email: string,
  password: string,
  name: string,
): Promise<AuthState> => {
  const res = await apiFetch(`${BASE_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, name }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Registration failed");
  }
  const data = normalizeAuthState(await res.json());
  if (!data) throw new Error("Invalid registration response");
  storeAuth(data);
  return data;
};

export type TeamMember = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "agent";
  isActive: boolean;
  assignedConversationsCount: number;
  lastSeenAt: string | null;
};

export const getTeamMembersApi = async (): Promise<TeamMember[]> => {
  const auth = getStoredAuth();
  if (!auth) return [];
  const res = await apiFetch(`${BASE_URL}/auth/users`, {
    headers: authHeaders(),
  });
  if (!res.ok) return [];
  return normalizeTeamMembers(await res.json());
};

export const createAgentApi = async (
  email: string,
  password: string,
  name: string,
): Promise<TeamMember> => {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");
  const res = await apiFetch(`${BASE_URL}/auth/users`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ email, password, name }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Failed to create agent");
  }
  const member = normalizeTeamMember(unwrapData(await res.json()));
  if (!member) throw new Error("Invalid team member response");
  return member;
};

export const deactivateAgentApi = async (id: string): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/auth/users/${id}/deactivate`, {
    method: "PATCH",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Failed to deactivate agent");
  }
};

export const reactivateAgentApi = async (id: string): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/auth/users/${id}/reactivate`, {
    method: "PATCH",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Failed to reactivate agent");
  }
};

// ── Onboarding ────────────────────────────────────────────────────────────

export const fetchOnboardingStatus = async (): Promise<{ completed: boolean }> => {
  const auth = getStoredAuth();
  if (!auth) return { completed: false };
  try {
    const res = await apiFetch(`${BASE_URL}/auth/onboarding-status`, {
      headers: authHeaders(),
    });
    if (!res.ok) return { completed: false };
    const data = await res.json() as { completed?: boolean };
    return { completed: Boolean(data.completed) };
  } catch {
    return { completed: false };
  }
};

export const completeOnboardingApi = async (): Promise<void> => {
  const auth = getStoredAuth();
  if (!auth || auth.user.role !== "admin") return;
  try {
    await apiFetch(`${BASE_URL}/auth/onboarding/complete`, {
      method: "POST",
      headers: authHeaders(),
    });
  } catch { /* non-critical — never block navigation */ }
};

// ── Channel management ────────────────────────────────────────────────────

export type TelegramChannelInfo = {
  connected: boolean;
  botUsername: string | null;
  botName: string | null;
  webhookSet: boolean;
};

export type ChannelsData = {
  telegram: TelegramChannelInfo;
};

export const fetchChannels = async (): Promise<ChannelsData> => {
  const res = await apiFetch(`${BASE_URL}/settings/channels`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to fetch channels");
  return normalizeChannelsData(await res.json());
};

export const connectTelegramChannel = async (
  botToken: string,
): Promise<{ botUsername: string | null; botName: string | null; webhookSet: boolean }> => {
  const res = await apiFetch(`${BASE_URL}/settings/channels/telegram/connect`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ botToken }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Failed to connect Telegram");
  }
  const channel = normalizeTelegramChannel(unwrapData(await res.json()));
  return {
    botUsername: channel.botUsername,
    botName: channel.botName,
    webhookSet: channel.webhookSet,
  };
};

export const disconnectTelegramChannel = async (): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/settings/channels/telegram`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to disconnect Telegram");
};

export const fetchWorkspace = async (): Promise<{ name: string; bookingSlug: string }> => {
  const res = await apiFetch(`${BASE_URL}/settings/workspace`, {
    headers: authHeaders(),
  });
  if (!res.ok) return { name: '', bookingSlug: '' };
  const data = await res.json() as { name?: string; bookingSlug?: string };
  return {
    name: typeof data.name === 'string' ? data.name : '',
    bookingSlug: typeof data.bookingSlug === 'string' ? data.bookingSlug : '',
  };
};

export const updateWorkspace = async (
  dto: { name?: string; bookingSlug?: string },
): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/settings/workspace`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });
  if (!res.ok) throw new Error("Failed to update workspace");
};
