import { apiFetch, authHeaders } from "./authApi";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type BookingService = {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: number | null;
  color: string | null;
  isActive: boolean;
};

export type BookingResource = {
  id: string;
  tenantId: string;
  name: string;
  avatarUrl: string | null;
  color: string | null;
  timezone: string;
  availability: {
    weekdays: Record<string, { from: string; to: string }[] | null>;
  };
  isActive: boolean;
};

export type Booking = {
  id: string;
  tenantId: string;
  contactId: string;
  conversationId: string | null;
  pipelineId: string | null;
  serviceId: string | null;
  serviceName: string | null;
  serviceDuration: number | null;
  resourceId: string | null;
  resourceName: string | null;
  startAt: string;
  endAt: string;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  notes: string | null;
  source: string | null;
  createdAt: string;
  updatedAt: string;
};

const apiJson = async <T>(input: string, init?: RequestInit): Promise<T> => {
  const res = await apiFetch(input, init);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? "Request failed");
  }
  const body = await res.json() as unknown;
  // Handle both { data: T } wrapped and plain T (array or object) responses
  if (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "data" in (body as Record<string, unknown>)
  ) {
    return (body as { data: T }).data;
  }
  return body as T;
};

// ── Services ──────────────────────────────────────────────────────────────────

export const fetchServices = (): Promise<BookingService[]> =>
  apiJson<BookingService[]>(`${BASE_URL}/services`, { headers: authHeaders() });

export const createService = (dto: {
  name: string;
  description?: string;
  durationMinutes?: number;
  price?: number;
  color?: string;
}): Promise<BookingService> =>
  apiJson<BookingService>(`${BASE_URL}/services`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const updateService = (
  serviceId: string,
  dto: {
    name?: string;
    description?: string;
    durationMinutes?: number;
    price?: number;
    color?: string;
    isActive?: boolean;
  },
): Promise<BookingService> =>
  apiJson<BookingService>(`${BASE_URL}/services/${serviceId}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const deleteService = (serviceId: string): Promise<void> =>
  apiJson<void>(`${BASE_URL}/services/${serviceId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

// ── Resources ─────────────────────────────────────────────────────────────────

export const fetchResources = (): Promise<BookingResource[]> =>
  apiJson<BookingResource[]>(`${BASE_URL}/resources`, { headers: authHeaders() });

export const createResource = (dto: {
  name: string;
  color?: string;
  timezone?: string;
}): Promise<BookingResource> =>
  apiJson<BookingResource>(`${BASE_URL}/resources`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const updateResource = (
  resourceId: string,
  dto: {
    name?: string;
    color?: string;
    timezone?: string;
    isActive?: boolean;
  },
): Promise<BookingResource> =>
  apiJson<BookingResource>(`${BASE_URL}/resources/${resourceId}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const deleteResource = (resourceId: string): Promise<void> =>
  apiJson<void>(`${BASE_URL}/resources/${resourceId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

// ── Bookings ──────────────────────────────────────────────────────────────────

export const fetchContactBookings = (contactId: string): Promise<Booking[]> =>
  apiJson<Booking[]>(`${BASE_URL}/bookings/contact/${contactId}`, {
    headers: authHeaders(),
  });

export const fetchAllBookings = (params?: {
  resourceId?: string;
  status?: string;
}): Promise<Booking[]> => {
  const qs = new URLSearchParams();
  if (params?.resourceId) qs.set("resourceId", params.resourceId);
  if (params?.status) qs.set("status", params.status);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return apiJson<Booking[]>(`${BASE_URL}/bookings${query}`, {
    headers: authHeaders(),
  });
};

export const createBooking = (dto: {
  contactId: string;
  serviceId?: string;
  resourceId?: string;
  conversationId?: string;
  pipelineId?: string;
  startAt: string;
  endAt?: string;
  notes?: string;
  source?: string;
}): Promise<Booking> =>
  apiJson<Booking>(`${BASE_URL}/bookings`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const updateBooking = (
  bookingId: string,
  dto: {
    serviceId?: string;
    resourceId?: string;
    startAt?: string;
    endAt?: string;
    status?: string;
    notes?: string;
  },
): Promise<Booking> =>
  apiJson<Booking>(`${BASE_URL}/bookings/${bookingId}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(dto),
  });

export const cancelBooking = (bookingId: string): Promise<Booking> =>
  apiJson<Booking>(`${BASE_URL}/bookings/${bookingId}/cancel`, {
    method: "PATCH",
    headers: authHeaders(),
  });
