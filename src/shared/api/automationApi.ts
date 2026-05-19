import { apiFetch, authHeaders } from "./authApi";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const unwrapData = (value: unknown): unknown =>
  isRecord(value) && "data" in value ? value.data : value;

export type AutomationTrigger =
  | "conversation_created"
  | "message_received"
  | "idle_timeout";

export type AutomationAction =
  | { type: "send_message"; text: string }
  | { type: "assign"; mode: "round_robin" | "manual"; agentId?: string };

export type AutomationRule = {
  id: string;
  tenantId: string;
  name: string;
  isActive: boolean;
  triggerType: AutomationTrigger;
  conditions: { keywords?: string[] } | null;
  actions: AutomationAction[];
  delayMs: number | null;
  createdAt: string;
};

export type CreateRulePayload = {
  name: string;
  triggerType: AutomationTrigger;
  conditions?: { keywords?: string[] } | null;
  actions: AutomationAction[];
  delayMs?: number | null;
};

const normalizeRule = (value: unknown): AutomationRule | null => {
  if (!isRecord(value)) return null;
  const id = typeof value.id === "string" ? value.id : "";
  const tenantId = typeof value.tenantId === "string" ? value.tenantId : "";
  const name = typeof value.name === "string" ? value.name : "";
  const triggerType =
    value.triggerType === "conversation_created" ||
    value.triggerType === "message_received" ||
    value.triggerType === "idle_timeout"
      ? value.triggerType
      : "conversation_created";
  if (!id || !name) return null;

  return {
    id,
    tenantId,
    name,
    isActive: Boolean(value.isActive),
    triggerType,
    conditions: isRecord(value.conditions)
      ? { keywords: Array.isArray(value.conditions.keywords)
        ? value.conditions.keywords.filter((keyword): keyword is string => typeof keyword === "string")
        : undefined }
      : null,
    actions: Array.isArray(value.actions)
      ? (value.actions.filter(isRecord) as AutomationAction[])
      : [],
    delayMs: typeof value.delayMs === "number" ? value.delayMs : null,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
  };
};

const normalizeRules = (value: unknown): AutomationRule[] => {
  const source = unwrapData(value);
  if (!Array.isArray(source)) return [];
  return source
    .map(normalizeRule)
    .filter((rule): rule is AutomationRule => rule !== null);
};

export const getRulesApi = async (): Promise<AutomationRule[]> => {
  const res = await apiFetch(`${BASE_URL}/automation/rules`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to fetch rules");
  return normalizeRules(await res.json());
};

export const createRuleApi = async (payload: CreateRulePayload): Promise<AutomationRule> => {
  const res = await apiFetch(`${BASE_URL}/automation/rules`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to create rule");
  const rule = normalizeRule(unwrapData(await res.json()));
  if (!rule) throw new Error("Invalid rule response");
  return rule;
};

export const updateRuleApi = async (
  id: string,
  patch: Partial<CreateRulePayload> & { isActive?: boolean },
): Promise<AutomationRule> => {
  const res = await apiFetch(`${BASE_URL}/automation/rules/${id}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error("Failed to update rule");
  const rule = normalizeRule(unwrapData(await res.json()));
  if (!rule) throw new Error("Invalid rule response");
  return rule;
};

export const deleteRuleApi = async (id: string): Promise<void> => {
  const res = await apiFetch(`${BASE_URL}/automation/rules/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok && res.status !== 204) throw new Error("Failed to delete rule");
};
