import { apiFetch, authHeaders } from "./authApi";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type Timeframe = "7d" | "30d" | "90d";

export type AnalyticsOverview = {
  newContacts: number;
  activeConversations: number;
  bookingsCount: number;
  bookingCancellationRate: number;
  pipelineContactsRate: number;
  avgResponseTimeMinutes: number | null;
};

export type SourceRow = { source: string; count: number };

export type PipelineStageRow = {
  pipelineId: string;
  pipelineName: string;
  stageId: string;
  stageName: string;
  count: number;
};

export type BookingStatusRow = { status: string; count: number };

export type BookingResourceRow = {
  resourceId: string | null;
  resourceName: string | null;
  count: number;
};

export type AnalyticsResult = {
  timeframe: { from: string; to: string };
  overview: AnalyticsOverview;
  sourceBreakdown: SourceRow[];
  pipelineStages: PipelineStageRow[];
  bookingsByStatus: BookingStatusRow[];
  bookingsByResource: BookingResourceRow[];
};

export function buildTimeRange(timeframe: Timeframe): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  const days = timeframe === "7d" ? 7 : timeframe === "30d" ? 30 : 90;
  from.setDate(from.getDate() - days);
  return { from: from.toISOString(), to: to.toISOString() };
}

export async function fetchAnalytics(timeframe: Timeframe): Promise<AnalyticsResult> {
  const { from, to } = buildTimeRange(timeframe);
  const qs = new URLSearchParams({ from, to });
  const res = await apiFetch(`${BASE_URL}/analytics?${qs.toString()}`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? "Failed to load analytics");
  }
  return res.json() as Promise<AnalyticsResult>;
}
