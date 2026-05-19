// Public booking API — no auth required

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: number | null;
  color: string | null;
};

export type PublicResource = {
  id: string;
  name: string;
  color: string | null;
  timezone: string;
};

export type PublicBookingPage = {
  businessName: string;
  slug: string;
  services: PublicService[];
  resources: PublicResource[];
};

export type BookingConfirmation = {
  bookingId: string;
  conversationId: string;
  startAt: string;
  endAt: string;
  status: string;
};

const apiJson = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? "Request failed");
  }
  const body = (await res.json()) as { data?: T } | T;
  // Handle both {data: T} and plain T responses
  if (body !== null && typeof body === "object" && "data" in body) {
    return (body as { data: T }).data;
  }
  return body as T;
};

export const fetchPublicBookingPage = (slug: string): Promise<PublicBookingPage> =>
  apiJson<PublicBookingPage>(`${BASE_URL}/public/book/${encodeURIComponent(slug)}`);

export const fetchAvailableSlots = (
  slug: string,
  params: {
    date: string;
    serviceId?: string;
    resourceId?: string;
  },
): Promise<{ slots: string[] }> => {
  const qs = new URLSearchParams({ date: params.date });
  if (params.serviceId) qs.set("serviceId", params.serviceId);
  if (params.resourceId) qs.set("resourceId", params.resourceId);
  return apiJson<{ slots: string[] }>(
    `${BASE_URL}/public/book/${encodeURIComponent(slug)}/slots?${qs.toString()}`,
  );
};

export const submitPublicBooking = (
  slug: string,
  dto: {
    serviceId?: string;
    resourceId?: string;
    startAt: string;
    name: string;
    phone?: string;
    email?: string;
    notes?: string;
  },
): Promise<BookingConfirmation> =>
  apiJson<BookingConfirmation>(`${BASE_URL}/public/book/${encodeURIComponent(slug)}`, {
    method: "POST",
    body: JSON.stringify(dto),
  });
