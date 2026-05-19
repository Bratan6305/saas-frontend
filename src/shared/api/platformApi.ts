const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type PlatformAdminUser = {
  id: string;
  email: string;
  name: string;
  platformRole: "platform_admin";
};

export type PlatformAuthState = {
  token: string;
  admin: PlatformAdminUser;
};

const STORAGE_KEY = "platform-auth";
const AUTH_EVENT = "platform-auth:changed";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const normalizeAdmin = (value: unknown): PlatformAdminUser | null => {
  if (!isRecord(value)) return null;
  const id = typeof value.id === "string" ? value.id : "";
  const email = typeof value.email === "string" ? value.email : "";
  const name = typeof value.name === "string" && value.name.trim() ? value.name : email;
  if (!id || !email) return null;
  return { id, email, name, platformRole: "platform_admin" };
};

const normalizePlatformAuthState = (value: unknown): PlatformAuthState | null => {
  if (!isRecord(value)) return null;
  const token = typeof value.token === "string" ? value.token : "";
  const admin = normalizeAdmin(value.admin);
  if (!token || !admin) return null;
  return { token, admin };
};

// ── Storage ───────────────────────────────────────────────────────────────

export const getStoredPlatformAuth = (): PlatformAuthState | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = normalizePlatformAuthState(JSON.parse(raw));
    if (!parsed) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
};

const notifyPlatformAuthChanged = (state: PlatformAuthState | null): void => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<PlatformAuthState | null>(AUTH_EVENT, { detail: state }),
  );
};

export const storePlatformAuth = (state: PlatformAuthState): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  notifyPlatformAuthChanged(state);
};

export const clearPlatformAuth = (): void => {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
  notifyPlatformAuthChanged(null);
};

// ── Cross-tab sync ────────────────────────────────────────────────────────

export const subscribePlatformAuthChanges = (
  callback: (state: PlatformAuthState | null) => void,
): (() => void) => {
  const handleCustom = (e: Event) => {
    callback((e as CustomEvent<PlatformAuthState | null>).detail);
  };
  // storage event fires in OTHER tabs when localStorage changes
  const handleStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    callback(e.newValue ? getStoredPlatformAuth() : null);
  };

  window.addEventListener(AUTH_EVENT, handleCustom);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(AUTH_EVENT, handleCustom);
    window.removeEventListener("storage", handleStorage);
  };
};

// ── Fetch ─────────────────────────────────────────────────────────────────

// Automatically injects Bearer token and handles 401 uniformly.
// Callers do not need to pass Authorization headers manually.
export const platformApiFetch = async (input: string, init?: RequestInit): Promise<Response> => {
  const auth = getStoredPlatformAuth();
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (auth) headers.set("Authorization", `Bearer ${auth.token}`);

  const res = await fetch(input, { ...init, headers });
  if (res.status === 401) {
    clearPlatformAuth();
    if (typeof window !== "undefined" && window.location.pathname !== "/platform/login") {
      window.location.replace("/platform/login");
    }
    throw new Error("Session expired — please log in again");
  }
  return res;
};

// ── Auth API ──────────────────────────────────────────────────────────────

export const platformLogin = async (
  email: string,
  password: string,
): Promise<PlatformAuthState> => {
  // Login uses plain fetch — no token available yet
  const res = await fetch(`${BASE_URL}/platform/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Login failed");
  }
  const data = normalizePlatformAuthState(await res.json());
  if (!data) throw new Error("Invalid login response");
  storePlatformAuth(data);
  return data;
};

export const platformMe = async (): Promise<PlatformAdminUser> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/auth/me`);
  if (!res.ok) throw new Error("Failed to fetch platform admin profile");
  const admin = normalizeAdmin(await res.json() as unknown);
  if (!admin) throw new Error("Invalid admin response");
  return admin;
};

export type SeedError = Error & { status: number };

export const platformSeedAdmin = async (params: {
  name: string;
  email: string;
  password: string;
  seedSecret: string;
}): Promise<{ id: string; email: string; name: string }> => {
  const res = await fetch(`${BASE_URL}/platform/auth/seed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    const error = new Error(err.message ?? "Seed failed") as SeedError;
    error.status = res.status;
    throw error;
  }
  return res.json() as Promise<{ id: string; email: string; name: string }>;
};

// ── Lifecycle API ─────────────────────────────────────────────────────────

export const suspendWorkspace = async (id: string, reason?: string): Promise<void> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/workspaces/${id}/suspend`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? null }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Failed to suspend workspace");
  }
};

export type ImpersonationStartResult = {
  token: string;
  expiresAt: string;
  workspace: { id: string; name: string };
  user: { id: string; name: string; email: string; role: string };
};

export const startImpersonation = async (workspaceId: string): Promise<ImpersonationStartResult> => {
  const res = await platformApiFetch(
    `${BASE_URL}/platform/support/workspaces/${workspaceId}/impersonate`,
    { method: "POST", body: JSON.stringify({}) },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Failed to start impersonation");
  }
  return res.json() as Promise<ImpersonationStartResult>;
};

export const reactivateWorkspace = async (id: string): Promise<void> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/workspaces/${id}/reactivate`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message ?? "Failed to reactivate workspace");
  }
};

// ── Dashboard API ─────────────────────────────────────────────────────────

export type PlatformMetrics = {
  totalWorkspaces: number;
  activeWorkspaces: number;
  suspendedWorkspaces: number;
  totalUsers: number;
  totalConversations: number;
  connectedChannels: number;
};

export type WorkspaceRow = {
  id: string;
  name: string;
  status: "active" | "suspended" | "archived";
  createdAt: string;
  lastActivityAt: string | null;
  ownerEmail: string | null;
  ownerName: string | null;
};

const normalizeMetrics = (value: unknown): PlatformMetrics => {
  const src = isRecord(value) ? value : {};
  const n = (k: string) => (typeof src[k] === "number" ? (src[k] as number) : 0);
  return {
    totalWorkspaces: n("totalWorkspaces"),
    activeWorkspaces: n("activeWorkspaces"),
    suspendedWorkspaces: n("suspendedWorkspaces"),
    totalUsers: n("totalUsers"),
    totalConversations: n("totalConversations"),
    connectedChannels: n("connectedChannels"),
  };
};

const normalizeWorkspaceRow = (value: unknown): WorkspaceRow | null => {
  if (!isRecord(value)) return null;
  const id = typeof value.id === "string" ? value.id : "";
  const name = typeof value.name === "string" ? value.name : "";
  if (!id || !name) return null;
  const rawStatus = value.status;
  const status: WorkspaceRow["status"] =
    rawStatus === "suspended" ? "suspended"
    : rawStatus === "archived" ? "archived"
    : "active";
  return {
    id,
    name,
    status,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date(0).toISOString(),
    lastActivityAt: typeof value.lastActivityAt === "string" ? value.lastActivityAt : null,
    ownerEmail: typeof value.ownerEmail === "string" ? value.ownerEmail : null,
    ownerName: typeof value.ownerName === "string" ? value.ownerName : null,
  };
};

export const fetchPlatformMetrics = async (): Promise<PlatformMetrics> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/dashboard/metrics`);
  if (!res.ok) throw new Error("Failed to fetch platform metrics");
  return normalizeMetrics(await res.json() as unknown);
};

export const fetchPlatformWorkspaces = async (): Promise<WorkspaceRow[]> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/dashboard/workspaces`);
  if (!res.ok) throw new Error("Failed to fetch platform workspaces");
  const data = await res.json() as unknown;
  const list = Array.isArray(data) ? data : [];
  return list.map(normalizeWorkspaceRow).filter((r): r is WorkspaceRow => r !== null);
};

// ── Support API ───────────────────────────────────────────────────────────

export type WorkspaceOverview = {
  workspace: {
    id: string;
    name: string;
    status: "active" | "suspended" | "archived";
    createdAt: string;
    onboardingCompletedAt: string | null;
    lastActivityAt: string | null;
    suspendedAt: string | null;
    suspendedReason: string | null;
    ownerEmail: string | null;
    ownerName: string | null;
  };
  channels: {
    telegram: {
      connected: boolean;
      botUsername: string | null;
      botName: string | null;
      webhookSet: boolean;
    };
  };
  teamCount: number;
  conversationCount: number;
};

export type SupportTeamMember = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "agent";
  isActive: boolean;
  lastSeenAt: string | null;
  createdAt: string;
};

export type SupportConversation = {
  id: string;
  status: string;
  channel: string;
  lastMessageAt: string;
  createdAt: string;
  assignedToName: string | null;
};

export type SupportAutomationRule = {
  id: string;
  name: string;
  isActive: boolean;
  triggerType: string;
  actionsCount: number;
  createdAt: string;
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const bool = (v: unknown): boolean => Boolean(v);
const num = (v: unknown): number => (typeof v === "number" ? v : 0);

export const fetchWorkspaceOverview = async (id: string): Promise<WorkspaceOverview> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/support/workspaces/${id}`);
  if (!res.ok) throw new Error("Failed to fetch workspace overview");
  const d = await res.json() as Record<string, unknown>;
  const ws = isRecord(d.workspace) ? d.workspace : {};
  const ch = isRecord(d.channels) ? d.channels : {};
  const tg = isRecord((ch as Record<string, unknown>).telegram) ? (ch as Record<string, unknown>).telegram as Record<string, unknown> : {};
  return {
    workspace: {
      id: str(ws.id),
      name: str(ws.name),
      status: (ws.status === "suspended" ? "suspended" : ws.status === "archived" ? "archived" : "active"),
      createdAt: str(ws.createdAt),
      onboardingCompletedAt: strOrNull(ws.onboardingCompletedAt),
      lastActivityAt: strOrNull(ws.lastActivityAt),
      suspendedAt: strOrNull(ws.suspendedAt),
      suspendedReason: strOrNull(ws.suspendedReason),
      ownerEmail: strOrNull(ws.ownerEmail),
      ownerName: strOrNull(ws.ownerName),
    },
    channels: {
      telegram: {
        connected: bool(tg.connected),
        botUsername: strOrNull(tg.botUsername),
        botName: strOrNull(tg.botName),
        webhookSet: bool(tg.webhookSet),
      },
    },
    teamCount: num(d.teamCount),
    conversationCount: num(d.conversationCount),
  };
};

export const fetchWorkspaceTeam = async (id: string): Promise<SupportTeamMember[]> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/support/workspaces/${id}/team`);
  if (!res.ok) throw new Error("Failed to fetch workspace team");
  const list = await res.json() as unknown[];
  return list
    .filter(isRecord)
    .map((u) => ({
      id: str(u.id),
      email: str(u.email),
      name: str(u.name),
      role: u.role === "admin" ? "admin" as const : "agent" as const,
      isActive: bool(u.isActive),
      lastSeenAt: strOrNull(u.lastSeenAt),
      createdAt: str(u.createdAt),
    }))
    .filter((u) => u.id && u.email);
};

export const fetchWorkspaceConversations = async (
  id: string,
): Promise<{ conversations: SupportConversation[]; total: number }> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/support/workspaces/${id}/conversations`);
  if (!res.ok) throw new Error("Failed to fetch workspace conversations");
  const d = await res.json() as Record<string, unknown>;
  const list = Array.isArray(d.conversations) ? d.conversations : [];
  return {
    conversations: list.filter(isRecord).map((c) => ({
      id: str(c.id),
      status: str(c.status),
      channel: str(c.channel),
      lastMessageAt: str(c.lastMessageAt),
      createdAt: str(c.createdAt),
      assignedToName: strOrNull(c.assignedToName),
    })).filter((c) => c.id),
    total: num(d.total),
  };
};

export const fetchWorkspaceAutomation = async (id: string): Promise<SupportAutomationRule[]> => {
  const res = await platformApiFetch(`${BASE_URL}/platform/support/workspaces/${id}/automation`);
  if (!res.ok) throw new Error("Failed to fetch workspace automation");
  const list = await res.json() as unknown[];
  return list
    .filter(isRecord)
    .map((r) => ({
      id: str(r.id),
      name: str(r.name),
      isActive: bool(r.isActive),
      triggerType: str(r.triggerType),
      actionsCount: num(r.actionsCount),
      createdAt: str(r.createdAt),
    }))
    .filter((r) => r.id);
};
