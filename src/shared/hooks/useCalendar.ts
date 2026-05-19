"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { getSocket } from "@/shared/api/socket";
import {
  fetchAllBookings,
  fetchResources,
  type Booking,
  type BookingResource,
} from "@/shared/api/bookingApi";
import { getStoredAuth } from "@/shared/api/authApi";

export type CalendarView = "day" | "week";

// ── Date helpers ──────────────────────────────────────────────────────────────

// YYYY-MM-DD in local timezone (avoids UTC date-shift on toISOString)
export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Monday of the week containing `date`
export function getWeekStart(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

// 7 days starting from weekStart
export function getWeekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });
}

// ── Upsert helper (same pattern as useBookings) ───────────────────────────────

function upsert(current: Booking[], incoming: Booking): Booking[] {
  const idx = current.findIndex((b) => b.id === incoming.id);
  if (idx !== -1) {
    const next = [...current];
    next[idx] = incoming;
    return next;
  }
  return [...current, incoming];
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useCalendar() {
  const [view, setView] = useState<CalendarView>("week");
  const [currentDate, setCurrentDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [allBookings, setAllBookings] = useState<Booking[]>([]);
  const [resources, setResources] = useState<BookingResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedResourceIds, setSelectedResourceIds] = useState<Set<string>>(
    new Set(),
  );

  // Keep a stable ref to avoid stale closures in socket handler
  const selectedIdsRef = useRef(selectedResourceIds);
  selectedIdsRef.current = selectedResourceIds;

  // ── Initial load ────────────────────────────────────────────────────────────

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bks, rscs] = await Promise.all([
        fetchAllBookings(),
        fetchResources(),
      ]);
      setAllBookings(Array.isArray(bks) ? bks : []);
      setResources(Array.isArray(rscs) ? rscs : []);
    } catch {
      // Non-critical — display empty calendar rather than crashing
      setAllBookings([]);
      setResources([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── Realtime ────────────────────────────────────────────────────────────────
  // All booking.updated events update the master list regardless of filter.
  // visibleBookings re-computes from the master list on every change.

  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth) return;

    const socket = getSocket();

    const handleBookingUpdated = (payload: {
      action: "created" | "updated" | "cancelled";
      booking: Booking;
    }) => {
      setAllBookings((current) =>
        upsert(Array.isArray(current) ? current : [], payload.booking),
      );
    };

    socket.on("booking.updated", handleBookingUpdated);
    return () => {
      socket.off("booking.updated", handleBookingUpdated);
    };
  }, []);

  // ── Navigation ──────────────────────────────────────────────────────────────

  const navigate = useCallback(
    (direction: -1 | 1) => {
      setCurrentDate((d) => {
        const next = new Date(d);
        if (view === "day") {
          next.setDate(next.getDate() + direction);
        } else {
          next.setDate(next.getDate() + direction * 7);
        }
        return next;
      });
    },
    [view],
  );

  const goToday = useCallback(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    setCurrentDate(d);
  }, []);

  // ── Resource filtering ──────────────────────────────────────────────────────

  const toggleResource = useCallback((id: string) => {
    setSelectedResourceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearResourceFilter = useCallback(() => {
    setSelectedResourceIds(new Set());
  }, []);

  // ── Computed: visible bookings ──────────────────────────────────────────────

  const weekStart = useMemo(() => getWeekStart(currentDate), [currentDate]);
  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);

  const visibleBookings = useMemo(() => {
    const safe = Array.isArray(allBookings) ? allBookings : [];

    // Date-range filter
    let filtered: Booking[];
    if (view === "day") {
      const dateStr = toLocalDateString(currentDate);
      filtered = safe.filter((b) => {
        try {
          return toLocalDateString(new Date(b.startAt)) === dateStr;
        } catch {
          return false;
        }
      });
    } else {
      const rangeEnd = new Date(weekDays[6]);
      rangeEnd.setHours(23, 59, 59, 999);
      filtered = safe.filter((b) => {
        try {
          const t = new Date(b.startAt).getTime();
          return t >= weekStart.getTime() && t <= rangeEnd.getTime();
        } catch {
          return false;
        }
      });
    }

    // Resource filter (empty set = show all)
    if (selectedResourceIds.size > 0) {
      filtered = filtered.filter(
        (b) => b.resourceId != null && selectedResourceIds.has(b.resourceId),
      );
    }

    // Exclude cancelled (show separately or dimmed)
    // Cancelled bookings are kept — BookingBlock renders them dimmed
    return filtered;
  }, [allBookings, view, currentDate, weekStart, weekDays, selectedResourceIds]);

  return {
    view,
    setView,
    currentDate,
    weekStart,
    weekDays,
    visibleBookings,
    allBookings,
    resources,
    loading,
    selectedResourceIds,
    toggleResource,
    clearResourceFilter,
    navigate,
    goToday,
    reload: load,
  };
}
