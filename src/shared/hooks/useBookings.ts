"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { getSocket } from "@/shared/api/socket";
import {
  fetchContactBookings,
  createBooking,
  updateBooking,
  cancelBooking,
  type Booking,
} from "@/shared/api/bookingApi";
import { getStoredAuth } from "@/shared/api/authApi";

export type { Booking };

type State = {
  bookings: Booking[];
  loading: boolean;
  error: string | null;
};

// Upsert by id: if booking exists replace it, otherwise prepend.
// This makes all state mutations idempotent — no duplicates regardless
// of whether the socket event arrives before or after the API response.
function upsert(current: Booking[], incoming: Booking): Booking[] {
  const idx = current.findIndex((b) => b.id === incoming.id);
  if (idx !== -1) {
    const next = [...current];
    next[idx] = incoming;
    return next;
  }
  return [incoming, ...current];
}

export function useBookings(contactId: string | null) {
  const [state, setState] = useState<State>({
    bookings: [],
    loading: false,
    error: null,
  });

  const contactIdRef = useRef(contactId);
  contactIdRef.current = contactId;

  // ── Initial load ─────────────────────────────────────────────────────────

  useEffect(() => {
    if (!contactId) {
      setState({ bookings: [], loading: false, error: null });
      return;
    }

    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));

    fetchContactBookings(contactId)
      .then((result) => {
        if (!alive) return;
        // API may return plain array or { data: [] } — ensure we always have an array
        const bookings = Array.isArray(result) ? result : [];
        setState({ bookings, loading: false, error: null });
      })
      .catch((e) => {
        if (!alive) return;
        setState((s) => ({
          ...s,
          loading: false,
          error: e instanceof Error ? e.message : "Failed to load bookings",
        }));
      });

    return () => { alive = false; };
  }, [contactId]);

  // ── Realtime: booking.updated ─────────────────────────────────────────────
  // Uses upsert so that a socket event for a booking already added by the
  // create() action (or vice-versa) does not produce a duplicate entry.

  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth || !contactId) return;

    const socket = getSocket();

    const handleBookingUpdated = (payload: {
      action: "created" | "updated" | "cancelled";
      booking: Booking;
    }) => {
      if (payload.booking.contactId !== contactIdRef.current) return;

      setState((s) => {
        const current = Array.isArray(s.bookings) ? s.bookings : [];
        // upsert covers all three actions:
        //   created  → add if new, replace if already in state (from optimistic create)
        //   updated  → replace in-place
        //   cancelled→ replace in-place (status change)
        return { ...s, bookings: upsert(current, payload.booking) };
      });
    };

    socket.on("booking.updated", handleBookingUpdated);
    return () => { socket.off("booking.updated", handleBookingUpdated); };
  }, [contactId]);

  // ── Actions ──────────────────────────────────────────────────────────────

  const create = useCallback(
    async (dto: Parameters<typeof createBooking>[0]): Promise<Booking> => {
      const booking = await createBooking(dto);
      setState((s) => {
        const current = Array.isArray(s.bookings) ? s.bookings : [];
        // upsert: if socket already added this booking, replace; otherwise prepend
        return { ...s, bookings: upsert(current, booking) };
      });
      return booking;
    },
    [],
  );

  const update = useCallback(
    async (bookingId: string, dto: Parameters<typeof updateBooking>[1]): Promise<void> => {
      const updated = await updateBooking(bookingId, dto);
      setState((s) => {
        const current = Array.isArray(s.bookings) ? s.bookings : [];
        return { ...s, bookings: upsert(current, updated) };
      });
    },
    [],
  );

  const cancel = useCallback(async (bookingId: string): Promise<void> => {
    const cancelled = await cancelBooking(bookingId);
    setState((s) => {
      const current = Array.isArray(s.bookings) ? s.bookings : [];
      return { ...s, bookings: upsert(current, cancelled) };
    });
  }, []);

  return {
    ...state,
    create,
    update,
    cancel,
  };
}
