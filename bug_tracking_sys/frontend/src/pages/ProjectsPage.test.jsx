import { act, render, screen, waitFor, within } from "@testing-library/react";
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

const ADMIN = sessionUser({
  id: 1,
  username: "admin",
  role: "administrator",
  role_display: "Administrator",
});

const TESTER = sessionUser({
  id: 2,
  username: "tess",
  role: "tester",
  role_display: "Tester",
});

const PROJECT_ONE = {
  id: 1,
  name: "Orbit Platform",
  description: "Track defects across teams.",
  project_key: "ORBIT",
  start_date: "2026-01-15",
  end_date: "2026-06-30",
  created_by: 1,
  created_by_username: "admin",
  members_count: 2,
  modules_count: 1,
};

const PROJECT_TWO = {
  id: 2,
  name: "Code Analyzer",
  description: "",
  project_key: "ANALYZER",
  start_date: "2026-02-01",
  end_date: null,
  created_by: 1,
  created_by_username: "admin",
  members_count: 0,
  modules_count: 0,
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

describe("Projects list page", () => {
  it("shows a loading state before the project list resolves", async () => {
    let resolveProjects;
    mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET projects/": () =>
        new Promise((resolve) => {
          resolveProjects = resolve;
        }),
    });

    renderApp("/projects");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Projects" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading projects");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await waitFor(() => expect(resolveProjects).toBeTypeOf("function"));
    await act(async () => {
      resolveProjects(jsonResponse({ count: 1, results: [PROJECT_ONE] }));
    });

    expect(await screen.findByText("Orbit Platform")).toBeInTheDocument();
  });

  it("lists projects with formatted dates and admin management actions", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET projects/": jsonResponse({
        count: 2,
        results: [PROJECT_ONE, PROJECT_TWO],
      }),
    });

    renderApp("/projects");

    await screen.findByRole("heading", { level: 1, name: "Projects" });
    expect(await screen.findByText("Orbit Platform")).toBeInTheDocument();
    expect(screen.getByText("2 total")).toBeInTheDocument();

    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(3);

    const row = within(table)
      .getByText("Orbit Platform")
      .closest("tr");
    expect(within(row).getByText("ORBIT")).toBeInTheDocument();
    expect(within(row).getByText("Track defects across teams.")).toBeInTheDocument();
    expect(within(row).getByText("Jan 15, 2026")).toBeInTheDocument();
    expect(within(row).getByText("Jun 30, 2026")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "View Orbit Platform" })).toHaveAttribute(
      "href",
      "/projects/1",
    );
    expect(within(row).getByRole("link", { name: "Edit Orbit Platform" })).toHaveAttribute(
      "href",
      "/projects/1/edit",
    );

    const secondRow = within(table).getByText("Code Analyzer").closest("tr");
    expect(within(secondRow).getByText("Not set")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Create project" })).toHaveAttribute(
      "href",
      "/projects/new",
    );

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: "Projects" })).toHaveAttribute(
      "href",
      "/projects",
    );

    const listCall = fetchMock.mock.calls.find(
      ([url]) => url === `${BASE_URL}/projects/`,
    );
    expect(listCall).toBeTruthy();
    expect(listCall[1].credentials).toBe("include");
  });

  it("shows view-only projects to non-administrators without management controls", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: TESTER }),
      "GET projects/": jsonResponse({ count: 1, results: [PROJECT_ONE] }),
    });

    renderApp("/projects");

    expect(await screen.findByText("Orbit Platform")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View Orbit Platform" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Edit Orbit Platform" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Create project" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/View the projects you are authorized to access/i),
    ).toBeInTheDocument();

    const requestedUrls = fetchMock.mock.calls.map(([url]) => url);
    expect(requestedUrls).not.toContain(`${BASE_URL}/users/`);
  });

  it("shows an admin empty state with a create link", async () => {
    mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET projects/": jsonResponse({ count: 0, results: [] }),
    });

    renderApp("/projects");

    expect(
      await screen.findByText("No projects have been created yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create the first project" }),
    ).toHaveAttribute("href", "/projects/new");
  });

  it("shows a non-admin empty state without a create link", async () => {
    mockApi({
      "GET auth/me/": jsonResponse({ user: TESTER }),
      "GET projects/": jsonResponse({ count: 0, results: [] }),
    });

    renderApp("/projects");

    expect(
      await screen.findByText("No projects are assigned to you yet."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /create/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Ask an Administrator to add you as a member/i),
    ).toBeInTheDocument();
  });

  it("shows a load error and reloads when retry is clicked", async () => {
    let listCalls = 0;
    mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET projects/": () => {
        listCalls += 1;
        if (listCalls === 1) {
          return apiErrorResponse(500, "server_error", "Projects are unavailable.");
        }
        return jsonResponse({ count: 1, results: [PROJECT_ONE] });
      },
    });
    const user = userEvent.setup();

    renderApp("/projects");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Projects are unavailable.",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Orbit Platform")).toBeInTheDocument();
    expect(listCalls).toBe(2);
  });

  it("redirects anonymous visitors to the login page", async () => {
    mockApi({
      "GET auth/me/": unauthenticatedResponse(),
    });

    renderApp("/projects");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Log in" }),
    ).toBeInTheDocument();
  });
});
