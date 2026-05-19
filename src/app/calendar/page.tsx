"use client";

import { useEffect, useRef, useMemo, memo } from "react";
import { useRouter } from "next/navigation";
import { getStoredAuth } from "@/shared/api/authApi";
import { useTranslation } from "@/i18n";
import { LeftNav } from "@/widgets/LeftNav/LeftNav";
import {
  useCalendar,
  toLocalDateString,
  type CalendarView,
} from "@/shared/hooks/useCalendar";
import type { Booking, BookingResource } from "@/shared/api/bookingApi";

// ── Constants ──────────────────────────────────────────────────────────────────

const HOUR_HEIGHT = 64; // px per hour
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// ── Positioning ────────────────────────────────────────────────────────────────

type PositionedBooking = {
  booking: Booking;
  top: number;
  height: number;
  left: number;   // 0–1
  width: number;  // 0–1
};

function positionBookings(bookings: Booking[]): PositionedBooking[] {
  if (bookings.length === 0) return [];

  const minToY = (m: number) => (m / 60) * HOUR_HEIGHT;

  const items = bookings.map((b) => {
    const s = new Date(b.startAt);
    const e = new Date(b.endAt);
    const startMin = s.getHours() * 60 + s.getMinutes();
    const endMin = e.getHours() * 60 + e.getMinutes();
    // Guard against zero-duration or invalid bookings
    const safeEnd = Math.max(endMin, startMin + 15);
    return { id: b.id, startMin, endMin: safeEnd, booking: b };
  });

  // Sort by start time for greedy lane assignment
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin);

  // lanes[i] = endMin of the last booking placed in lane i
  const lanes: number[] = [];
  const laneMap = new Map<string, number>();

  for (const item of sorted) {
    let lane = lanes.findIndex((endMin) => endMin <= item.startMin);
    if (lane === -1) {
      lane = lanes.length;
      lanes.push(item.endMin);
    } else {
      lanes[lane] = item.endMin;
    }
    laneMap.set(item.id, lane);
  }

  const totalLanes = Math.max(lanes.length, 1);

  return items.map((item) => {
    const lane = laneMap.get(item.id) ?? 0;
    return {
      booking: item.booking,
      top: minToY(item.startMin),
      height: Math.max(minToY(item.endMin - item.startMin), HOUR_HEIGHT / 4),
      left: lane / totalLanes,
      width: 1 / totalLanes,
    };
  });
}

// ── Color helpers ──────────────────────────────────────────────────────────────

const STATUS_BG: Record<string, string> = {
  pending: "bg-yellow-900/30 border-yellow-600/50",
  confirmed: "bg-blue-900/30 border-blue-600/50",
  completed: "bg-[#1e1e1e] border-[#3d3d3d]",
  cancelled: "bg-[#1a1a1a] border-[#2a2a2a] opacity-40",
};

const STATUS_TEXT: Record<string, string> = {
  pending: "text-yellow-300",
  confirmed: "text-blue-300",
  completed: "text-[#666]",
  cancelled: "text-[#444] line-through",
};

const STATUS_ACCENT: Record<string, string> = {
  pending: "#ca8a04",
  confirmed: "#3b82f6",
  completed: "#4b5563",
  cancelled: "#374151",
};

function accentColor(booking: Booking): string {
  // Service color takes priority over status color
  // serviceName is a string; we don't have service.color on the Booking type,
  // so fall back to status-based accent
  return STATUS_ACCENT[booking.status] ?? "#3b82f6";
}

// ── BookingBlock ───────────────────────────────────────────────────────────────

const BookingBlock = memo(function BookingBlock({
  positioned,
  containerWidth,
}: {
  positioned: PositionedBooking;
  containerWidth: number;
}) {
  const { booking, top, height, left, width } = positioned;
  const color = accentColor(booking);
  const bg = STATUS_BG[booking.status] ?? STATUS_BG.pending;
  const text = STATUS_TEXT[booking.status] ?? STATUS_TEXT.pending;
  const startTime = new Date(booking.startAt).toLocaleTimeString("en", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const showResource = height >= HOUR_HEIGHT / 2 && booking.resourceName;
  const isNarrow = width * containerWidth < 80;

  return (
    <div
      className={`absolute rounded border overflow-hidden select-none cursor-default transition-opacity ${bg}`}
      style={{
        top: `${top}px`,
        height: `${height}px`,
        left: `calc(${left * 100}% + 1px)`,
        width: `calc(${width * 100}% - 2px)`,
        borderLeftColor: color,
        borderLeftWidth: "3px",
      }}
      title={`${booking.serviceName ?? "No service"} · ${startTime}${booking.resourceName ? ` · ${booking.resourceName}` : ""}`}
    >
      <div className="px-1.5 py-1 h-full flex flex-col overflow-hidden">
        <p className={`text-[10px] font-semibold leading-tight truncate ${text}`}>
          {isNarrow ? startTime : (booking.serviceName ?? "—")}
        </p>
        {!isNarrow && (
          <p className="text-[9px] text-[#555] leading-tight mt-0.5">{startTime}</p>
        )}
        {showResource && !isNarrow && (
          <p className="text-[9px] text-[#444] leading-tight truncate mt-auto">
            {booking.resourceName}
          </p>
        )}
      </div>
    </div>
  );
});

// ── DayColumn ──────────────────────────────────────────────────────────────────

const DayColumn = memo(function DayColumn({
  bookings,
  isToday,
  dateStr,
}: {
  bookings: Booking[];
  isToday: boolean;
  dateStr: string;
}) {
  const positioned = useMemo(() => positionBookings(bookings), [bookings]);
  const colRef = useRef<HTMLDivElement>(null);
  const widthRef = useRef(120);

  useEffect(() => {
    if (!colRef.current) return;
    const ro = new ResizeObserver(([entry]) => {
      widthRef.current = entry.contentRect.width;
    });
    ro.observe(colRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={colRef}
      className={`relative flex-1 min-w-0 border-l border-[#232323] ${isToday ? "bg-blue-500/[0.03]" : ""}`}
      style={{ height: `${HOUR_HEIGHT * 24}px` }}
    >
      {/* Hour dividers */}
      {HOURS.map((h) => (
        <div
          key={h}
          className="absolute left-0 right-0 border-t border-[#1e1e1e]"
          style={{ top: `${h * HOUR_HEIGHT}px` }}
        />
      ))}

      {/* Current time indicator (shown in every column so it spans the full week grid) */}
      <CurrentTimeLine dateStr={dateStr} />

      {/* Booking blocks */}
      {positioned.map((p) => (
        <BookingBlock
          key={p.booking.id}
          positioned={p}
          containerWidth={widthRef.current}
        />
      ))}
    </div>
  );
});

// ── CurrentTimeLine ────────────────────────────────────────────────────────────

function CurrentTimeLine({ dateStr }: { dateStr: string }) {
  const today = toLocalDateString(new Date());
  if (dateStr !== today) return null;

  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const top = (minutes / 60) * HOUR_HEIGHT;

  return (
    <div
      className="absolute left-0 right-0 z-10 pointer-events-none flex items-center"
      style={{ top: `${top}px` }}
    >
      <div className="w-2 h-2 rounded-full bg-red-500 -ml-1 shrink-0" />
      <div className="flex-1 h-px bg-red-500" />
    </div>
  );
}

// ── TimeGutter ─────────────────────────────────────────────────────────────────

function TimeGutter() {
  return (
    <div className="w-12 shrink-0 relative" style={{ height: `${HOUR_HEIGHT * 24}px` }}>
      {HOURS.map((h) => (
        <div
          key={h}
          className="absolute right-2 text-[10px] text-[#3a3a3a] leading-none"
          style={{ top: `${h * HOUR_HEIGHT - 6}px` }}
        >
          {h === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
        </div>
      ))}
    </div>
  );
}

// ── Resource filter pills ──────────────────────────────────────────────────────

function ResourceFilter({
  resources,
  selectedIds,
  onToggle,
  onClear,
}: {
  resources: BookingResource[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  if (resources.length === 0) return null;

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <button
        onClick={onClear}
        className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
          selectedIds.size === 0
            ? "bg-blue-600 border-blue-600 text-white"
            : "border-[#2d2d2d] text-[#555] hover:text-[#888]"
        }`}
      >
        {t("cal.resource.all")}
      </button>
      {resources.map((r) => {
        const active = selectedIds.has(r.id);
        return (
          <button
            key={r.id}
            onClick={() => onToggle(r.id)}
            className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors flex items-center gap-1.5 ${
              active
                ? "border-blue-600 bg-blue-600/10 text-blue-300"
                : "border-[#2d2d2d] text-[#555] hover:text-[#888]"
            }`}
          >
            {r.color && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: r.color }}
              />
            )}
            {r.name}
          </button>
        );
      })}
    </div>
  );
}

// ── Day header label ───────────────────────────────────────────────────────────

function DayHeaderCell({
  date,
  isToday,
}: {
  date: Date;
  isToday: boolean;
}) {
  const dayName = DAY_NAMES[(date.getDay() + 6) % 7]; // shift Sun=0 → index 6
  const dayNum = date.getDate();

  return (
    <div className="flex-1 min-w-0 flex flex-col items-center py-2 border-l border-[#232323]">
      <span className={`text-[10px] uppercase tracking-wider ${isToday ? "text-blue-400" : "text-[#444]"}`}>
        {dayName}
      </span>
      <span
        className={`text-sm font-semibold mt-0.5 w-7 h-7 flex items-center justify-center rounded-full ${
          isToday ? "bg-blue-600 text-white" : "text-[#888]"
        }`}
      >
        {dayNum}
      </span>
    </div>
  );
}

// ── View header string ─────────────────────────────────────────────────────────

function formatViewLabel(view: CalendarView, date: Date, weekDays: Date[]): string {
  if (view === "day") {
    return date.toLocaleDateString("en", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }
  const first = weekDays[0];
  const last = weekDays[6];
  const sameMonth = first.getMonth() === last.getMonth();
  if (sameMonth) {
    return `${first.toLocaleDateString("en", { month: "long" })} ${first.getDate()}–${last.getDate()}, ${first.getFullYear()}`;
  }
  return `${first.toLocaleDateString("en", { month: "short", day: "numeric" })} – ${last.toLocaleDateString("en", { month: "short", day: "numeric" })}, ${last.getFullYear()}`;
}

// ── Calendar page ──────────────────────────────────────────────────────────────

export default function CalendarPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const gridRef = useRef<HTMLDivElement>(null);

  // Auth guard
  useEffect(() => {
    if (!getStoredAuth()) router.replace("/login");
  }, [router]);

  const {
    view, setView,
    currentDate,
    weekDays,
    visibleBookings,
    resources,
    loading,
    selectedResourceIds,
    toggleResource,
    clearResourceFilter,
    navigate,
    goToday,
  } = useCalendar();

  const todayStr = toLocalDateString(new Date());

  // Scroll grid to current time (or 08:00) on mount
  useEffect(() => {
    if (!gridRef.current) return;
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    // Scroll so current time is roughly 2 hours from top of viewport
    const scrollTarget = Math.max(0, (minutes / 60 - 2) * HOUR_HEIGHT);
    gridRef.current.scrollTop = scrollTarget;
  }, []);

  // Reset scroll when switching views
  useEffect(() => {
    if (!gridRef.current) return;
    const now = new Date();
    const scrollTarget = Math.max(0, (now.getHours() - 2) * HOUR_HEIGHT);
    gridRef.current.scrollTop = scrollTarget;
  }, [view]);

  // ── Bookings grouped by date string ──────────────────────────────────────────

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of visibleBookings) {
      try {
        const key = toLocalDateString(new Date(b.startAt));
        const arr = map.get(key) ?? [];
        arr.push(b);
        map.set(key, arr);
      } catch { /* skip malformed */ }
    }
    return map;
  }, [visibleBookings]);

  const viewLabel = formatViewLabel(view, currentDate, weekDays);

  // ── Day view: single column ───────────────────────────────────────────────────

  const dayStr = toLocalDateString(currentDate);
  const dayBookings = bookingsByDate.get(dayStr) ?? [];

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen bg-[#141414] text-white">
      <LeftNav />

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">

        {/* ── Top header ─────────────────────────────────────────────────────── */}
        <div className="h-14 border-b border-[#2d2d2d] flex items-center gap-3 px-4 shrink-0">
          {/* View toggle */}
          <div className="flex rounded-lg border border-[#2d2d2d] overflow-hidden shrink-0">
            {(["week", "day"] as CalendarView[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  view === v
                    ? "bg-[#2d2d2d] text-white"
                    : "text-[#555] hover:text-[#888]"
                }`}
              >
                {t(`cal.view.${v}`)}
              </button>
            ))}
          </div>

          {/* Navigation */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => navigate(-1)}
              className="w-7 h-7 flex items-center justify-center rounded text-[#555] hover:text-white hover:bg-[#2d2d2d] transition-colors text-sm"
              aria-label="Previous"
            >
              ‹
            </button>
            <button
              onClick={() => navigate(1)}
              className="w-7 h-7 flex items-center justify-center rounded text-[#555] hover:text-white hover:bg-[#2d2d2d] transition-colors text-sm"
              aria-label="Next"
            >
              ›
            </button>
            <button
              onClick={goToday}
              className="px-2.5 py-1 text-[11px] rounded border border-[#2d2d2d] text-[#555] hover:text-white hover:border-[#444] transition-colors ml-1"
            >
              {t("cal.today")}
            </button>
          </div>

          {/* Date label */}
          <h1 className="text-sm font-semibold text-[#ccc] min-w-0 truncate flex-1">
            {viewLabel}
          </h1>

          {/* Loading spinner */}
          {loading && (
            <div className="w-4 h-4 border-2 border-[#2d2d2d] border-t-blue-500 rounded-full animate-spin shrink-0" />
          )}
        </div>

        {/* ── Resource filter ─────────────────────────────────────────────────── */}
        {resources.length > 0 && (
          <div className="px-4 py-2 border-b border-[#1e1e1e] shrink-0">
            <ResourceFilter
              resources={resources}
              selectedIds={selectedResourceIds}
              onToggle={toggleResource}
              onClear={clearResourceFilter}
            />
          </div>
        )}

        {/* ── Calendar grid ───────────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col overflow-hidden min-h-0 relative">

          {/* Day header row (sticky) */}
          <div className="flex border-b border-[#232323] shrink-0 bg-[#141414] z-10">
            {/* Gutter spacer */}
            <div className="w-12 shrink-0" />
            {view === "week" ? (
              weekDays.map((d) => (
                <DayHeaderCell
                  key={toLocalDateString(d)}
                  date={d}
                  isToday={toLocalDateString(d) === todayStr}
                />
              ))
            ) : (
              <DayHeaderCell
                date={currentDate}
                isToday={dayStr === todayStr}
              />
            )}
          </div>

          {/* Scrollable time grid */}
          <div ref={gridRef} className="flex-1 overflow-y-auto overflow-x-hidden min-h-0">
            <div className="flex" style={{ minHeight: `${HOUR_HEIGHT * 24}px` }}>
              {/* Time gutter */}
              <TimeGutter />

              {/* Day columns */}
              {view === "week" ? (
                weekDays.map((d) => {
                  const ds = toLocalDateString(d);
                  return (
                    <DayColumn
                      key={ds}
                      dateStr={ds}
                      bookings={bookingsByDate.get(ds) ?? []}
                      isToday={ds === todayStr}
                    />
                  );
                })
              ) : (
                <div className="flex-1 relative" style={{ height: `${HOUR_HEIGHT * 24}px` }}>
                  <CurrentTimeLine dateStr={dayStr} />
                  <DayColumn
                    dateStr={dayStr}
                    bookings={dayBookings}
                    isToday={dayStr === todayStr}
                  />
                </div>
              )}
            </div>

          </div>

          {/* Empty state */}
          {!loading && visibleBookings.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <p className="text-xs text-[#333]">
                {t(view === "day" ? "cal.empty.day" : "cal.empty.week")}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
