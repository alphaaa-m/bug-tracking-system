import { vi } from "vitest";

export const BASE_URL = "http://localhost:8000/api/v1";

export const ROLE_LABELS = {
  tester: "Tester",
  developer: "Developer",
  team_lead: "Team Lead",
  manager: "Manager",
  administrator: "Administrator",
};

export function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => (name.toLowerCase() === "content-type" ? "application/json" : null),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

export function apiErrorResponse(status, code, message, details = null) {
  return jsonResponse({ error: { code, message, details } }, status);
}

export function sessionUser(overrides = {}) {
  const role = overrides.role || "tester";
  return {
    id: 1,
    username: "alice",
    email: "alice@example.com",
    first_name: "Alice",
    last_name: "Example",
    role,
    role_display: ROLE_LABELS[role] || role,
    is_active: true,
    ...overrides,
  };
}

export function unauthenticatedResponse() {
  return apiErrorResponse(
    403,
    "not_authenticated",
    "Authentication credentials were not provided.",
  );
}

/**
 * Stub fetch with a route table keyed by "<METHOD> <path>" (without the API
 * base URL). Handlers may be response objects or functions receiving the
 * fetch init object.
 */
export function mockApi(routes) {
  const fetchMock = vi.fn(async (url, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    const target = String(url);
    const path = target.startsWith(`${BASE_URL}/`)
      ? target.slice(BASE_URL.length + 1)
      : target;
    const route =
      routes[`${method} ${path}`] || routes[`${method} ${path.split("?")[0]}`];

    if (!route) {
      throw new Error(`Unexpected API request: ${method} ${url}`);
    }

    return typeof route === "function" ? route(init, url) : route;
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function clearCookies() {
  if (typeof document === "undefined" || !document.cookie) {
    return;
  }
  for (const rawCookie of document.cookie.split(";")) {
    const name = rawCookie.split("=")[0]?.trim();
    if (name) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  }
}
