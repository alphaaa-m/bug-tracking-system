import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App.jsx";
import {
  BASE_URL,
  apiErrorResponse,
  clearCookies,
  jsonResponse,
  mockApi,
  sessionUser,
  unauthenticatedResponse,
} from "../test/apiMocks.js";
import { ROLE_DEFINITIONS } from "./roles.js";

const HEALTH_PAYLOAD = {
  status: "ok",
  service: "bug-tracking-system-api",
  api_version: "v1",
  timestamp: "2026-12-18T10:15:00+00:00",
  message: "Backend and database are healthy.",
  database: { status: "ok", engine: "postgresql" },
};

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

afterEach(() => {
  clearCookies();
  localStorage.clear();
  sessionStorage.clear();
});

function renderApp(initialPath) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>,
  );
}

describe("Protected routes and session checks", () => {
  it("shows a session-check state and redirects anonymous visitors to login", async () => {
    let resolveMe;
    mockApi({
      "GET auth/me/": () =>
        new Promise((resolve) => {
          resolveMe = resolve;
        }),
    });

    renderApp("/dashboard/tester");

    expect(screen.getByRole("status")).toHaveTextContent(/Checking your session/i);
    expect(screen.queryByRole("heading", { name: "Tester Dashboard" })).not.toBeInTheDocument();

    await act(async () => {
      resolveMe(unauthenticatedResponse());
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Log in" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Tester Dashboard" })).not.toBeInTheDocument();
  });

  it("shows a session error with a working retry when the backend is unreachable", async () => {
    let attempts = 0;
    mockApi({
      "GET auth/me/": () => {
        attempts += 1;
        if (attempts === 1) {
          throw new TypeError("Failed to fetch");
        }
        return jsonResponse({ user: sessionUser({ role: "manager", username: "mary" }) });
      },
    });
    const user = userEvent.setup();

    renderApp("/dashboard/manager");

    const sessionError = await screen.findByRole("alert");
    expect(sessionError).toHaveTextContent("Unable to verify your session");
    expect(sessionError).toHaveTextContent(/Unable to reach the backend server/i);

    await user.click(screen.getByRole("button", { name: "Retry session check" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Manager Dashboard" }),
    ).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it.each(ROLE_DEFINITIONS.map((definition) => [definition.label, definition]))(
    "renders the %s dashboard with role-specific navigation and placeholders",
    async (_label, definition) => {
      const account = sessionUser({
        role: definition.value,
        username: `user_${definition.value}`,
      });
      mockApi({
        "GET auth/me/": jsonResponse({ user: account }),
      });

      renderApp(definition.dashboardPath);

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: `${definition.label} Dashboard`,
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByText(new RegExp(`This is the ${definition.label} dashboard placeholder`)),
      ).toBeInTheDocument();

      for (const focusItem of definition.focus) {
        expect(
          screen.getByRole("heading", { level: 2, name: focusItem.title }),
        ).toBeInTheDocument();
      }

      const banner = screen.getByRole("banner");
      expect(within(banner).getByText(account.username)).toBeInTheDocument();
      expect(within(banner).getByText(definition.label)).toBeInTheDocument();
      expect(within(banner).getByRole("button", { name: "Logout" })).toBeInTheDocument();

      const nav = within(banner).getByRole("navigation", { name: /primary navigation/i });
      for (const item of definition.nav) {
        if (item.planned) {
          expect(within(nav).getByText(item.label)).toHaveAttribute("aria-disabled", "true");
        } else {
          expect(within(nav).getByRole("link", { name: item.label })).toHaveAttribute(
            "href",
            item.to,
          );
        }
      }

      if (definition.value === "administrator") {
        expect(screen.getByRole("link", { name: "Open User Management" })).toHaveAttribute(
          "href",
          "/admin/users",
        );
      } else {
        expect(
          screen.queryByRole("link", { name: "Open User Management" }),
        ).not.toBeInTheDocument();
      }
    },
  );

  it("redirects /dashboard to the dashboard matching the user's role", async () => {
    mockApi({
      "GET auth/me/": jsonResponse({
        user: sessionUser({ role: "team_lead", username: "lead" }),
      }),
    });

    renderApp("/dashboard");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Team Lead Dashboard" }),
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard/team-lead",
    );
  });

  it("shows an access-denied state when a user opens another role's dashboard", async () => {
    mockApi({
      "GET auth/me/": jsonResponse({ user: sessionUser({ role: "tester", username: "alice" }) }),
    });

    renderApp("/dashboard/developer");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Access denied" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your role (Tester) does not have permission to view this page.",
    );
    expect(screen.getByRole("link", { name: "Go to your dashboard" })).toHaveAttribute(
      "href",
      "/dashboard/tester",
    );
    expect(
      screen.queryByRole("heading", { name: "Developer Dashboard" }),
    ).not.toBeInTheDocument();
  });

  it("blocks non-administrators from the admin user-management page without loading users", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: sessionUser({ role: "developer", username: "dev" }) }),
    });

    renderApp("/admin/users");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Access denied" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Developer/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("heading", { name: "User Management" }),
    ).not.toBeInTheDocument();
  });

  it("logs out, sends the CSRF token, and returns to the public home page", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: sessionUser({ role: "tester", username: "alice" }) }),
      "GET auth/csrf/": jsonResponse({ csrfToken: "logout-csrf-token" }),
      "POST auth/logout/": jsonResponse({ message: "Logout successful." }),
      "GET health/": jsonResponse(HEALTH_PAYLOAD),
    });
    const user = userEvent.setup();

    renderApp("/dashboard/tester");
    await screen.findByRole("heading", { level: 1, name: "Tester Dashboard" });

    await user.click(screen.getByRole("button", { name: "Logout" }));

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Bug Tracking and Automated Python Code Analysis System",
      }),
    ).toBeInTheDocument();

    const logoutCall = fetchMock.mock.calls.find(
      ([url]) => url === `${BASE_URL}/auth/logout/`,
    );
    expect(logoutCall).toBeTruthy();
    const [, init] = logoutCall;
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.headers["X-CSRFToken"]).toBe("logout-csrf-token");

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: "Login" })).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("button", { name: "Logout" })).not.toBeInTheDocument();
  });

  it("keeps the session active and reports an error when logout fails", async () => {
    mockApi({
      "GET auth/me/": jsonResponse({ user: sessionUser({ role: "tester", username: "alice" }) }),
      "GET auth/csrf/": jsonResponse({ csrfToken: "logout-csrf-token" }),
      "POST auth/logout/": apiErrorResponse(500, "server_error", "Logout is temporarily unavailable."),
    });
    const user = userEvent.setup();

    renderApp("/dashboard/tester");
    await screen.findByRole("heading", { level: 1, name: "Tester Dashboard" });

    await user.click(screen.getByRole("button", { name: "Logout" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Logout is temporarily unavailable.",
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Tester Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logout" })).toBeEnabled();
  });
});
