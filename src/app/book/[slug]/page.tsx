"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import {
  fetchPublicBookingPage,
  fetchAvailableSlots,
  submitPublicBooking,
  type PublicBookingPage,
  type PublicService,
  type PublicResource,
} from "@/shared/api/publicBookingApi";

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatPrice(price: number | null): string {
  if (price === null || price === 0) return "Free";
  return `$${price}`;
}

// Generate next N days (YYYY-MM-DD) starting from tomorrow
function getUpcomingDates(count = 30): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = 1; i <= count; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

// ── Page component ─────────────────────────────────────────────────────────

type Phase = "loading" | "not_found" | "select" | "form" | "success" | "error";

export default function PublicBookingPage() {
  const params = useParams();
  const slug = typeof params.slug === "string" ? params.slug : "";

  const [phase, setPhase] = useState<Phase>("loading");
  const [page, setPage] = useState<PublicBookingPage | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Selections
  const [selectedService, setSelectedService] = useState<PublicService | null>(null);
  const [selectedResource, setSelectedResource] = useState<PublicResource | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [slots, setSlots] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string>("");

  // Form
  const [form, setForm] = useState({ name: "", phone: "", email: "", notes: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const upcomingDates = getUpcomingDates(30);

  // Load page info
  useEffect(() => {
    if (!slug) return;
    fetchPublicBookingPage(slug)
      .then((data) => {
        setPage(data);
        // Auto-select if only one service
        if (data.services.length === 1) setSelectedService(data.services[0]);
        setPhase("select");
      })
      .catch((e) => {
        if (e instanceof Error && e.message.toLowerCase().includes("not found")) {
          setPhase("not_found");
        } else {
          setGlobalError(e instanceof Error ? e.message : "Failed to load booking page");
          setPhase("error");
        }
      });
  }, [slug]);

  // Load slots when date + service changes
  const loadSlots = useCallback(
    async (date: string) => {
      if (!date || !page) return;
      setSlotsLoading(true);
      setSlots([]);
      setSelectedSlot("");
      try {
        const result = await fetchAvailableSlots(slug, {
          date,
          serviceId: selectedService?.id,
          resourceId: selectedResource?.id,
        });
        setSlots(result.slots);
      } catch {
        setSlots([]);
      } finally {
        setSlotsLoading(false);
      }
    },
    [slug, page, selectedService, selectedResource],
  );

  useEffect(() => {
    if (selectedDate) loadSlots(selectedDate);
  }, [selectedDate, selectedService, selectedResource, loadSlots]);

  const handleSubmit = async () => {
    if (!form.name.trim()) { setFormError("Name is required"); return; }
    if (!form.phone.trim() && !form.email.trim()) {
      setFormError("Phone or email is required");
      return;
    }
    if (!selectedSlot) { setFormError("Please select a time slot"); return; }

    setFormError(null);
    setSubmitting(true);
    try {
      await submitPublicBooking(slug, {
        serviceId: selectedService?.id,
        resourceId: selectedResource?.id,
        startAt: selectedSlot,
        name: form.name.trim(),
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        notes: form.notes.trim() || undefined,
      });
      setPhase("success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      if (msg.toLowerCase().includes("no longer available") || msg.toLowerCase().includes("conflict")) {
        setFormError("This slot is no longer available. Please select another time.");
        setSelectedSlot("");
        if (selectedDate) void loadSlots(selectedDate);
      } else {
        setFormError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetBooking = () => {
    setSelectedService(page?.services.length === 1 ? page.services[0] : null);
    setSelectedResource(null);
    setSelectedDate("");
    setSlots([]);
    setSelectedSlot("");
    setForm({ name: "", phone: "", email: "", notes: "" });
    setFormError(null);
    setPhase("select");
  };

  // ── Render phases ──────────────────────────────────────────────────────────

  if (phase === "loading") {
    return (
      <div className="min-h-screen bg-[#0f0f0f] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
          <p className="text-sm text-[#555]">Loading…</p>
        </div>
      </div>
    );
  }

  if (phase === "not_found") {
    return (
      <div className="min-h-screen bg-[#0f0f0f] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-4xl mb-4">📅</p>
          <h1 className="text-xl font-semibold text-white mb-2">Booking page not found</h1>
          <p className="text-sm text-[#555]">This booking link may have expired or been removed.</p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="min-h-screen bg-[#0f0f0f] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-4xl mb-4">⚠️</p>
          <h1 className="text-lg font-semibold text-white mb-2">Something went wrong</h1>
          <p className="text-sm text-red-400">{globalError}</p>
        </div>
      </div>
    );
  }

  if (phase === "success") {
    return (
      <div className="min-h-screen bg-[#0f0f0f] flex items-center justify-center px-4">
        <div className="max-w-sm w-full text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto text-3xl">
            ✓
          </div>
          <h1 className="text-xl font-semibold text-white">Booking confirmed!</h1>
          <p className="text-sm text-[#888]">We'll be in touch to confirm your appointment.</p>

          {/* Summary */}
          <div className="bg-[#1a1a1a] border border-[#2d2d2d] rounded-xl p-4 text-left space-y-2 mt-4">
            {selectedService && (
              <div className="flex justify-between text-sm">
                <span className="text-[#555]">Service</span>
                <span className="text-white">{selectedService.name}</span>
              </div>
            )}
            {selectedResource && (
              <div className="flex justify-between text-sm">
                <span className="text-[#555]">With</span>
                <span className="text-white">{selectedResource.name}</span>
              </div>
            )}
            {selectedSlot && (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-[#555]">Date</span>
                  <span className="text-white">{formatDate(selectedSlot)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-[#555]">Time</span>
                  <span className="text-white">{formatTime(selectedSlot)}</span>
                </div>
              </>
            )}
          </div>

          <button
            onClick={resetBooking}
            className="w-full mt-4 py-2.5 rounded-xl border border-[#2d2d2d] text-sm text-[#888] hover:text-white hover:border-[#444] transition-colors"
          >
            Book another appointment
          </button>
        </div>
      </div>
    );
  }

  // ── Main booking UI ────────────────────────────────────────────────────────

  if (!page) return null;

  const hasResources = page.resources.length > 0;
  const canShowDates = !!selectedService || page.services.length === 0;
  const canShowSlots = canShowDates && !!selectedDate;
  const canShowForm = canShowSlots && !!selectedSlot;

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-[#0f0f0f]/95 backdrop-blur border-b border-[#1e1e1e] px-4 py-4">
        <div className="max-w-lg mx-auto">
          <h1 className="text-lg font-semibold text-white">{page.businessName}</h1>
          <p className="text-xs text-[#555] mt-0.5">Book an appointment</p>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-6">

        {/* 1 — Service selection */}
        {page.services.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-3">
              Select a service
            </h2>
            <div className="space-y-2">
              {page.services.map((svc) => {
                const isSelected = selectedService?.id === svc.id;
                return (
                  <button
                    key={svc.id}
                    onClick={() => {
                      setSelectedService(svc);
                      setSelectedDate("");
                      setSlots([]);
                      setSelectedSlot("");
                    }}
                    className={`w-full text-left rounded-xl border px-4 py-3.5 transition-all ${
                      isSelected
                        ? "border-blue-500 bg-blue-500/10"
                        : "border-[#2d2d2d] bg-[#1a1a1a] hover:border-[#3d3d3d]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {svc.color && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 mt-0.5"
                            style={{ backgroundColor: svc.color }}
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{svc.name}</p>
                          {svc.description && (
                            <p className="text-xs text-[#666] mt-0.5 line-clamp-2">{svc.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-medium text-white">{formatPrice(svc.price)}</p>
                        <p className="text-xs text-[#555]">{svc.durationMinutes} min</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 2 — Resource selection (optional) */}
        {hasResources && canShowDates && (
          <section>
            <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-3">
              Select a staff member
              <span className="ml-2 text-[#3a3a3a] normal-case font-normal tracking-normal">(optional)</span>
            </h2>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => { setSelectedResource(null); setSlots([]); setSelectedSlot(""); }}
                className={`px-3 py-1.5 rounded-full text-xs border transition-all ${
                  !selectedResource
                    ? "border-blue-500 bg-blue-500/10 text-blue-300"
                    : "border-[#2d2d2d] bg-[#1a1a1a] text-[#888] hover:border-[#3d3d3d]"
                }`}
              >
                Any
              </button>
              {page.resources.map((r) => (
                <button
                  key={r.id}
                  onClick={() => { setSelectedResource(r); setSlots([]); setSelectedSlot(""); }}
                  className={`px-3 py-1.5 rounded-full text-xs border transition-all flex items-center gap-1.5 ${
                    selectedResource?.id === r.id
                      ? "border-blue-500 bg-blue-500/10 text-blue-300"
                      : "border-[#2d2d2d] bg-[#1a1a1a] text-[#888] hover:border-[#3d3d3d]"
                  }`}
                >
                  {r.color && (
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color }} />
                  )}
                  {r.name}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 3 — Date selection */}
        {canShowDates && (
          <section>
            <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-3">
              Select a date
            </h2>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {upcomingDates.map((d) => {
                const dateObj = new Date(d + "T00:00:00Z");
                const isSelected = selectedDate === d;
                const dayName = dateObj.toLocaleDateString("en", { weekday: "short", timeZone: "UTC" });
                const dayNum = dateObj.toLocaleDateString("en", { day: "numeric", timeZone: "UTC" });
                const mon = dateObj.toLocaleDateString("en", { month: "short", timeZone: "UTC" });
                return (
                  <button
                    key={d}
                    onClick={() => setSelectedDate(d)}
                    className={`flex flex-col items-center py-2.5 px-1 rounded-lg border transition-all text-center ${
                      isSelected
                        ? "border-blue-500 bg-blue-500/10"
                        : "border-[#2d2d2d] bg-[#1a1a1a] hover:border-[#3d3d3d]"
                    }`}
                  >
                    <span className={`text-[10px] uppercase tracking-wide ${isSelected ? "text-blue-400" : "text-[#555]"}`}>
                      {dayName}
                    </span>
                    <span className={`text-sm font-semibold mt-0.5 ${isSelected ? "text-white" : "text-[#aaa]"}`}>
                      {dayNum}
                    </span>
                    <span className={`text-[10px] ${isSelected ? "text-blue-400" : "text-[#3a3a3a]"}`}>
                      {mon}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 4 — Time slot selection */}
        {canShowSlots && (
          <section>
            <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-3">
              Select a time
            </h2>
            {slotsLoading ? (
              <div className="grid grid-cols-4 gap-2">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="h-9 rounded-lg bg-[#1a1a1a] animate-pulse" />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <div className="rounded-xl border border-[#2d2d2d] bg-[#1a1a1a] px-4 py-6 text-center">
                <p className="text-sm text-[#555]">No available slots for this day</p>
                <p className="text-xs text-[#3a3a3a] mt-1">Try selecting another date</p>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {slots.map((slot) => {
                  const isSelected = selectedSlot === slot;
                  return (
                    <button
                      key={slot}
                      onClick={() => setSelectedSlot(isSelected ? "" : slot)}
                      className={`py-2 rounded-lg border text-xs font-medium transition-all ${
                        isSelected
                          ? "border-blue-500 bg-blue-500 text-white"
                          : "border-[#2d2d2d] bg-[#1a1a1a] text-[#aaa] hover:border-blue-500/50 hover:text-white"
                      }`}
                    >
                      {formatTime(slot)}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 5 — Contact form */}
        {canShowForm && (
          <section>
            <h2 className="text-xs font-semibold text-[#555] uppercase tracking-widest mb-3">
              Your details
            </h2>

            {/* Selection summary */}
            <div className="bg-[#1a1a1a] border border-[#2d2d2d] rounded-xl p-3 mb-4 space-y-1.5">
              {selectedService && (
                <div className="flex justify-between text-xs">
                  <span className="text-[#555]">Service</span>
                  <span className="text-[#ccc]">{selectedService.name}</span>
                </div>
              )}
              {selectedResource && (
                <div className="flex justify-between text-xs">
                  <span className="text-[#555]">With</span>
                  <span className="text-[#ccc]">{selectedResource.name}</span>
                </div>
              )}
              <div className="flex justify-between text-xs">
                <span className="text-[#555]">When</span>
                <span className="text-[#ccc]">{formatDate(selectedSlot)}, {formatTime(selectedSlot)}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#555] mb-1">Full name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="John Smith"
                  autoComplete="name"
                  className="w-full bg-[#1a1a1a] border border-[#2d2d2d] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs text-[#555] mb-1">Phone number</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+1 555 000 0000"
                  autoComplete="tel"
                  className="w-full bg-[#1a1a1a] border border-[#2d2d2d] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs text-[#555] mb-1">Email (optional)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="john@example.com"
                  autoComplete="email"
                  className="w-full bg-[#1a1a1a] border border-[#2d2d2d] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs text-[#555] mb-1">Notes (optional)</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Anything we should know…"
                  rows={3}
                  className="w-full bg-[#1a1a1a] border border-[#2d2d2d] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] outline-none focus:border-blue-500 transition-colors resize-none"
                />
              </div>

              {formError && (
                <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20">
                  <p className="text-xs text-red-400">{formError}</p>
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={submitting || !form.name.trim() || (!form.phone.trim() && !form.email.trim())}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium py-3.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
              >
                {submitting && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                {submitting ? "Confirming…" : "Confirm booking"}
              </button>

              <p className="text-center text-[11px] text-[#444]">
                By booking, you agree to be contacted about your appointment.
              </p>
            </div>
          </section>
        )}

        {/* Bottom padding for mobile */}
        <div className="h-8" />
      </div>
    </div>
  );
}
