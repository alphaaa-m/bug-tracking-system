import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BASE_URL,
  clearCookies,
  jsonResponse,
  mockApi,
  sessionUser,
} from "../test/apiMocks.js";
import * as authApi from "./auth.js";
import { apiClient, getCookie } from "./client.js";

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

afterEach(() => {
  clearCookies();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("session and CSRF handling", () => {
  it("reads and decodes the CSRF cookie, returning null when missing", () => {
    expect(getCookie("csrftoken")).toBeNull();
    document.cookie = "csrftoken=abc%20123";
    expect(getCookie("csrftoken")).toBe("abc 123");
  });

  it("attaches X-CSRFToken from the cookie to unsafe requests with credentials", async () => {
    document.cookie = "csrftoken=cookie-token";
    const fetchMock = mockApi({
      "PATCH users/2/": jsonResponse({ user: sessionUser({ id: 2, role: "manager" }) }),
    });

    await apiClient.patch("users/2/", { role: "manager" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/users/2/`);
    expect(init.method).toBe("PATCH");
    expect(init.credentials).toBe("include");
    expect(init.headers["X-CSRFToken"]).toBe("cookie-token");
    expect(JSON.parse(init.body)).toEqual({ role: "manager" });
  });

  it("does not attach CSRF headers to safe GET requests", async () => {
    document.cookie = "csrftoken=cookie-token";
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: sessionUser() }),
    });

    await apiClient.get("auth/me/");

    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("GET");
    expect(init.credentials).toBe("include");
    expect(init.headers["X-CSRFToken"]).toBeUndefined();
  });

  it("keeps an explicitly supplied CSRF token instead of the cookie value", async () => {
    document.cookie = "csrftoken=cookie-token";
    const fetchMock = mockApi({
      "POST auth/login/": jsonResponse({ message: "Login successful.", user: sessionUser() }),
    });

    await apiClient.post(
      "auth/login/",
      { identifier: "alice", password: "Secret123!" },
      { headers: { "X-CSRFToken": "explicit-token" } },
    );

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers["X-CSRFToken"]).toBe("explicit-token");
  });

  it("fetches a fresh CSRF token before posting login credentials", async () => {
    const user = sessionUser({ role: "developer", username: "dev" });
    const fetchMock = mockApi({
      "GET auth/csrf/": jsonResponse({ csrfToken: "fresh-login-token" }),
      "POST auth/login/": jsonResponse({ message: "Login successful.", user }),
    });

    const result = await authApi.login({
      identifier: "dev@example.com",
      password: "Secret123!",
    });

    expect(result.user).toEqual(user);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/auth/csrf/`);
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");

    const [loginUrl, loginInit] = fetchMock.mock.calls[1];
    expect(loginUrl).toBe(`${BASE_URL}/auth/login/`);
    expect(loginInit.method).toBe("POST");
    expect(loginInit.credentials).toBe("include");
    expect(loginInit.headers["X-CSRFToken"]).toBe("fresh-login-token");
    expect(JSON.parse(loginInit.body)).toEqual({
      identifier: "dev@example.com",
      password: "Secret123!",
    });
  });

  it("uses the existing CSRF cookie for logout without an extra request", async () => {
    document.cookie = "csrftoken=logout-token";
    const fetchMock = mockApi({
      "POST auth/logout/": jsonResponse({ message: "Logout successful." }),
    });

    await authApi.logout();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/auth/logout/`);
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.headers["X-CSRFToken"]).toBe("logout-token");
  });

  it("requests a CSRF token before logout when the cookie is missing", async () => {
    const fetchMock = mockApi({
      "GET auth/csrf/": jsonResponse({ csrfToken: "logout-fresh-token" }),
      "POST auth/logout/": jsonResponse({ message: "Logout successful." }),
    });

    await authApi.logout();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/auth/csrf/`);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(`${BASE_URL}/auth/logout/`);
    expect(init.headers["X-CSRFToken"]).toBe("logout-fresh-token");
  });

  it("does not persist tokens, passwords, or user data in web storage", async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    mockApi({
      "GET auth/csrf/": jsonResponse({ csrfToken: "csrf-token" }),
      "POST auth/login/": jsonResponse({
        message: "Login successful.",
        user: sessionUser(),
      }),
      "POST auth/logout/": jsonResponse({ message: "Logout successful." }),
    });

    await authApi.login({ identifier: "alice", password: "Secret123!" });
    await authApi.logout();

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
