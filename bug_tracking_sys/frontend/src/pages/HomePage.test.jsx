import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App.jsx";

const BASE_URL = "http://localhost:8000/api/v1";
const HEALTH_URL = `${BASE_URL}/health/`;

const healthyPayload = {
  status: "ok",
  service: "bug-tracking-system-api",
  api_version: "v1",
  timestamp: "2026-12-18T10:15:00+00:00",
  message: "Backend and database are healthy.",
  database: { status: "ok", engine: "postgresql" },
};

const databaseFailurePayload = {
  status: "error",
  service: "bug-tracking-system-api",
  api_version: "v1",
  timestamp: "2026-12-18T10:15:00+00:00",
  message: "Backend is running but the database is unavailable.",
  database: {
    status: "error",
    engine: "postgresql",
    detail: "Database connection failed.",
  },
};

function mockJsonResponse(body, status = 200) {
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

function renderApp(initialPath = "/") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

describe("Home page and backend connection status", () => {
  it("shows the project name, description, and a loading state before the health check resolves", async () => {
    let resolveFetch;
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderApp();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Bug Tracking and Automated Python Code Analysis System",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/centralized platform for reporting/i)).toBeInTheDocument();

    const statusCard = screen.getByTestId("connection-status");
    expect(statusCard).toHaveAttribute("data-status", "loading");
    expect(within(statusCard).getByText("Checking backend connection")).toBeInTheDocument();
    expect(within(statusCard).getByText("Checking connection\u2026")).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(HEALTH_URL);

    await act(async () => {
      resolveFetch(mockJsonResponse(healthyPayload));
    });

    await waitFor(() => {
      expect(statusCard).toHaveAttribute("data-status", "connected");
    });
  });

  it("displays real backend and database details after a successful health check", async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockJsonResponse(healthyPayload));
    vi.stubGlobal("fetch", fetchMock);

    renderApp();

    const statusCard = screen.getByTestId("connection-status");
    await waitFor(() => {
      expect(statusCard).toHaveAttribute("data-status", "connected");
    });

    expect(within(statusCard).getByText("Connected")).toBeInTheDocument();
    expect(
      within(statusCard).getByText("Backend and database are connected"),
    ).toBeInTheDocument();
    expect(within(statusCard).getByText("Backend and database are healthy.")).toBeInTheDocument();
    expect(within(statusCard).getByText("bug-tracking-system-api")).toBeInTheDocument();
    expect(within(statusCard).getByText("v1")).toBeInTheDocument();
    expect(within(statusCard).getByTestId("database-value")).toHaveTextContent(
      "PostgreSQL \u00b7 Connected",
    );
    expect(within(statusCard).getByText(`${BASE_URL}/health/`)).toBeInTheDocument();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(HEALTH_URL);
    expect(init.method).toBe("GET");
  });

  it("handles an unreachable backend gracefully and recovers on retry", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(mockJsonResponse(healthyPayload));
    vi.stubGlobal("fetch", fetchMock);

    renderApp();

    const statusCard = screen.getByTestId("connection-status");
    await waitFor(() => {
      expect(statusCard).toHaveAttribute("data-status", "error");
    });

    expect(within(statusCard).getByText("Backend unreachable")).toBeInTheDocument();
    expect(
      within(statusCard).getByText(/Unable to reach the backend server/i),
    ).toBeInTheDocument();
    expect(
      within(statusCard).queryByText("Backend and database are connected"),
    ).not.toBeInTheDocument();

    await user.click(within(statusCard).getByRole("button", { name: /retry connection/i }));

    await waitFor(() => {
      expect(statusCard).toHaveAttribute("data-status", "connected");
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(within(statusCard).getByText("Connected")).toBeInTheDocument();
  });

  it("shows a degraded state when the backend is up but the database is unavailable", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockJsonResponse(databaseFailurePayload, 503));
    vi.stubGlobal("fetch", fetchMock);

    renderApp();

    const statusCard = screen.getByTestId("connection-status");
    await waitFor(() => {
      expect(statusCard).toHaveAttribute("data-status", "degraded");
    });

    expect(within(statusCard).getByText("Database unavailable")).toBeInTheDocument();
    expect(
      within(statusCard).getByText("Backend reachable, database unavailable"),
    ).toBeInTheDocument();
    expect(within(statusCard).getByText(/Database connection failed\./)).toBeInTheDocument();
    expect(within(statusCard).getByTestId("database-value")).toHaveTextContent(
      "PostgreSQL \u00b7 Unavailable",
    );
    expect(within(statusCard).queryByText(/Connected/)).not.toBeInTheDocument();
  });

  it("shows an error state when the API URL is not configured", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderApp();

    const statusCard = screen.getByTestId("connection-status");
    await waitFor(() => {
      expect(statusCard).toHaveAttribute("data-status", "error");
    });

    expect(
      within(statusCard).getByText(/frontend API URL is not configured/i),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Frontend routing and layout", () => {
  it("renders the shared layout with navigation and footer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(mockJsonResponse(healthyPayload)));

    renderApp();

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /primary navigation/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /go to home page/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      "Bug Tracking and Automated Python Code Analysis System",
    );
  });

  it("renders a not-found page for unknown routes with a link back home", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(mockJsonResponse(healthyPayload)));

    renderApp("/does-not-exist");

    expect(screen.getByRole("heading", { level: 1, name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /return to home/i })).toHaveAttribute("href", "/");
  });
});
