"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getStoredAuth } from "@/shared/api/authApi";
import { LeftNav } from "@/widgets/LeftNav/LeftNav";
import { useAnalytics } from "@/shared/hooks/useAnalytics";
import { useTranslation } from "@/i18n";
import type { Timeframe, SourceRow, PipelineStageRow, BookingStatusRow, BookingResourceRow } from "@/shared/api/analyticsApi";

// ── Helpers ────────────────────────────────────────────────────────────────

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function fmtMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// ── StatCard ───────────────────────────────────────────────────────────────

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-[#161616] border border-[#222] rounded-xl p-4 flex flex-col gap-1">
      <span className="text-[11px] text-[#555] uppercase tracking-wider">{label}</span>
      <span className="text-2xl font-semibold text-white leading-tight">{value}</span>
      {sub && <span className="text-[11px] text-[#444]">{sub}</span>}
    </div>
  );
}

// ── HorizBar ───────────────────────────────────────────────────────────────

function HorizBar({ label, count, max, color = "bg-blue-600" }: {
  label: string;
  count: number;
  max: number;
  color?: string;
}) {
  const width = max > 0 ? Math.round((count / max) * 100) : 0;
  return (
    <div className="flex items-center gap-3 py-1">
      <span className="text-xs text-[#888] w-24 shrink-0 truncate capitalize">{label}</span>
      <div className="flex-1 h-2 bg-[#1e1e1e] rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${width}%` }} />
      </div>
      <span className="text-xs text-[#666] w-8 text-right tabular-nums">{count}</span>
    </div>
  );
}

// ── SourceSection ──────────────────────────────────────────────────────────

function SourceSection({ rows, t }: { rows: SourceRow[]; t: (k: string) => string }) {
  const max = rows.reduce((m, r) => Math.max(m, r.count), 0);
  const SOURCE_COLORS: Record<string, string> = {
    telegram: "bg-sky-500",
    instagram: "bg-pink-500",
    website: "bg-green-500",
    email: "bg-orange-500",
  };

  return (
    <section className="bg-[#161616] border border-[#222] rounded-xl p-5">
      <h2 className="text-sm font-medium text-[#888] mb-4">{t("analytics.source.title")}</h2>
      {rows.length === 0 ? (
        <p className="text-xs text-[#444] italic">{t("analytics.empty")}</p>
      ) : (
        <div className="flex flex-col gap-0.5">
          {rows.map((r) => (
            <HorizBar
              key={r.source}
              label={r.source === "unknown" ? t("analytics.source.unknown") : r.source}
              count={r.count}
              max={max}
              color={SOURCE_COLORS[r.source] ?? "bg-blue-600"}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// ── PipelineSection ────────────────────────────────────────────────────────

function PipelineSection({ rows, t }: { rows: PipelineStageRow[]; t: (k: string) => string }) {
  if (rows.length === 0) {
    return (
      <section className="bg-[#161616] border border-[#222] rounded-xl p-5">
        <h2 className="text-sm font-medium text-[#888] mb-4">{t("analytics.pipeline.title")}</h2>
        <p className="text-xs text-[#444] italic">{t("analytics.pipeline.empty")}</p>
      </section>
    );
  }

  // Group by pipeline
  const pipelinesMap = new Map<string, { name: string; stages: PipelineStageRow[] }>();
  for (const row of rows) {
    if (!pipelinesMap.has(row.pipelineId)) {
      pipelinesMap.set(row.pipelineId, { name: row.pipelineName, stages: [] });
    }
    pipelinesMap.get(row.pipelineId)!.stages.push(row);
  }

  return (
    <section className="bg-[#161616] border border-[#222] rounded-xl p-5">
      <h2 className="text-sm font-medium text-[#888] mb-4">{t("analytics.pipeline.title")}</h2>
      <div className="flex flex-col gap-5">
        {Array.from(pipelinesMap.values()).map((pipeline) => {
          const maxCount = pipeline.stages.reduce((m, s) => Math.max(m, s.count), 0);
          return (
            <div key={pipeline.name}>
              <p className="text-xs text-[#666] mb-2 font-medium">{pipeline.name}</p>
              <div className="flex flex-col gap-0.5">
                {pipeline.stages.map((s) => (
                  <HorizBar
                    key={s.stageId}
                    label={s.stageName}
                    count={s.count}
                    max={maxCount}
                    color="bg-violet-500"
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ── BookingSection ─────────────────────────────────────────────────────────

const STATUS_COLOR: Record<string, string> = {
  pending: "bg-yellow-500",
  confirmed: "bg-blue-500",
  completed: "bg-green-500",
  cancelled: "bg-red-500",
};

function BookingSection({
  byStatus,
  byResource,
  t,
}: {
  byStatus: BookingStatusRow[];
  byResource: BookingResourceRow[];
  t: (k: string) => string;
}) {
  const maxStatus = byStatus.reduce((m, r) => Math.max(m, r.count), 0);
  const maxResource = byResource.reduce((m, r) => Math.max(m, r.count), 0);

  return (
    <section className="bg-[#161616] border border-[#222] rounded-xl p-5">
      <h2 className="text-sm font-medium text-[#888] mb-4">{t("analytics.booking.title")}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <p className="text-xs text-[#555] mb-2">{t("analytics.booking.byStatus")}</p>
          {byStatus.length === 0 ? (
            <p className="text-xs text-[#444] italic">{t("analytics.empty")}</p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {byStatus.map((r) => (
                <HorizBar
                  key={r.status}
                  label={t(`booking.status.${r.status}`) || r.status}
                  count={r.count}
                  max={maxStatus}
                  color={STATUS_COLOR[r.status] ?? "bg-blue-600"}
                />
              ))}
            </div>
          )}
        </div>
        <div>
          <p className="text-xs text-[#555] mb-2">{t("analytics.booking.byResource")}</p>
          {byResource.length === 0 ? (
            <p className="text-xs text-[#444] italic">{t("analytics.empty")}</p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {byResource.map((r, i) => (
                <HorizBar
                  key={r.resourceId ?? `none-${i}`}
                  label={r.resourceName ?? t("analytics.booking.noResource")}
                  count={r.count}
                  max={maxResource}
                  color="bg-teal-500"
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

const TIMEFRAMES: Timeframe[] = ["7d", "30d", "90d"];

export default function AnalyticsPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const { data, loading, error, timeframe, setTimeframe, reload } = useAnalytics();

  useEffect(() => {
    if (!getStoredAuth()) router.replace("/login");
  }, [router]);

  const ov = data?.overview;

  return (
    <div className="flex h-screen bg-[#0e0e0e] text-white overflow-hidden">
      <LeftNav />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-14 border-b border-[#1e1e1e] flex items-center justify-between px-6 shrink-0">
          <h1 className="text-sm font-semibold text-white">{t("analytics.title")}</h1>
          <div className="flex items-center gap-1">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1 rounded-lg text-xs transition-colors ${
                  timeframe === tf
                    ? "bg-[#222] text-white"
                    : "text-[#555] hover:text-[#999] hover:bg-[#1a1a1a]"
                }`}
              >
                {t(`analytics.timeframe.${tf}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && (
            <div className="flex items-center justify-center h-48">
              <span className="text-sm text-[#555]">{t("analytics.loading")}</span>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center justify-center h-48 gap-3">
              <span className="text-sm text-red-400">{error}</span>
              <button
                onClick={() => void reload()}
                className="text-xs text-[#555] hover:text-white transition-colors"
              >
                {t("analytics.retry")}
              </button>
            </div>
          )}

          {data && !loading && (
            <div className="flex flex-col gap-5 max-w-4xl">
              {/* Overview cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <StatCard
                  label={t("analytics.overview.newContacts")}
                  value={String(ov!.newContacts)}
                />
                <StatCard
                  label={t("analytics.overview.activeConversations")}
                  value={String(ov!.activeConversations)}
                />
                <StatCard
                  label={t("analytics.overview.bookingsCount")}
                  value={String(ov!.bookingsCount)}
                />
                <StatCard
                  label={t("analytics.overview.cancellationRate")}
                  value={pct(ov!.bookingCancellationRate)}
                />
                <StatCard
                  label={t("analytics.overview.pipelineRate")}
                  value={pct(ov!.pipelineContactsRate)}
                  sub={t("analytics.overview.pipelineRate.sub")}
                />
                <StatCard
                  label={t("analytics.overview.responseTime")}
                  value={
                    ov!.avgResponseTimeMinutes != null
                      ? fmtMinutes(ov!.avgResponseTimeMinutes)
                      : t("analytics.na")
                  }
                  sub={ov!.avgResponseTimeMinutes != null ? t("analytics.overview.responseTime.sub") : undefined}
                />
              </div>

              <SourceSection rows={data.sourceBreakdown} t={t} />
              <PipelineSection rows={data.pipelineStages} t={t} />
              <BookingSection
                byStatus={data.bookingsByStatus}
                byResource={data.bookingsByResource}
                t={t}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
