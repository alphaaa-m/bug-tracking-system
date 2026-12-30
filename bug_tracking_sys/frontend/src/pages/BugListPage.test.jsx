import { render, screen, waitFor, within } from "@testing-library/react";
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
} from "../test/apiMocks.js";

const TESTER = sessionUser({
  id: 2,
  username: "tess",
  role: "tester",
  role_display: "Tester",
});

const MANAGER = sessionUser({
  id: 4,
  username: "morgan",
  role: "manager",
  role_display: "Manager",
});

const OPTIONS = {
  projects: [
    { id: 1, name: "Orbit Platform", project_key: "ORBIT" },
    { id: 2, name: "Code Analyzer", project_key: "ANALYZER" },
  ],
  modules: [
    { id: 11, project: 1, name: "Auth" },
    { id: 12, project: 1, name: "Billing" },
    { id: 13, project: 2, name: "Scanner" },
  ],
  assignees: [{ id: 3, username: "dev", first_name: "Dana", last_name: "Dev" }],
  statuses: [
    { value: "new", label: "New" },
    { value: "assigned", label: "Assigned" },
  ],
  severities: [
    { value: "critical", label: "Critical" },
    { value: "high", label: "High" },
    { value: "low", label: "Low" },
  ],
  priorities: [
    { value: "urgent", label: "Urgent" },
    { value: "medium", label: "Medium" },
  ],
  source_types: [{ value: "manual", label: "Manual" }],
  attachment_limits: {
    allowed_extensions: ["png", "jpg", "jpeg", "pdf", "txt"],
    max_size_bytes: 5 * 1024 * 1024,
    max_files_per_bug: 10,
  },
};

const BUG_ONE = {
  id: 7,
  bug_id: "BUG-000007",
  title: "Login fails on empty password",
  project: 1,
  project_name: "Orbit Platform",
  project_key: "ORBIT",
  module: 11,
  module_name: "Auth",
  severity: "high",
  severity_display: "High",
  priority: "urgent",
  priority_display: "Urgent",
  status: "new",
  status_display: "New",
  reporter_username: "tess",
  created_at: "2026-02-10T09:30:00Z",
  updated_at: "2026-02-10T09:30:00Z",
  attachments_count: 2,
};

const BUG_TWO = {
  ...BUG_ONE,
  id: 8,
  bug_id: "BUG-000008",
  title: "Scanner crashes on binary input",
  project: 2,
  project_name: "Code Analyzer",
  project_key: "ANALYZER",
  module: 13,
  module_name: "Scanner",
  severity: "low",
  severity_display: "Low",
  priority: "medium",
  priority_display: "Medium",
  status: "assigned",
  status_display: "Assigned",
  reporter_username: "dev",
  created_at: "2026-02-11T11:00:00Z",
  attachments_count: 0,
};

function listPayload(results, overrides = {}) {
  return {
    count: results.length,
    page: 1,
    page_size: 20,
    total_pages: results.length ? 1 : 0,
    next: null,
    previous: null,
    results,
    ...overrides,
  };
}

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

afterEach(() => {
  clearCookies();
  localStorage.clear();
  sessionStorage.clear();
});

function renderApp(initialPath, initialEntries) {
  return render(
    <MemoryRouter
      initialEntries={
        initialEntries || [initialPath]
      }
    >
      <App />
    </MemoryRouter>,
  );
}

function baseRoutes(overrides = {}) {
  return {
    "GET auth/me/": jsonResponse({ user: TESTER }),
    "GET bugs/filter-options/": jsonResponse(OPTIONS),
    "GET bugs/": jsonResponse(listPayload([BUG_ONE])),
    ...overrides,
  };
}

async function openList(overrides = {}) {
  const fetchMock = mockApi(baseRoutes(overrides));
  renderApp("/bugs");
  await screen.findByRole("heading", { level: 1, name: "Bug reports" });
  await screen.findByText("Login fails on empty password");
  return fetchMock;
}

function lastListUrl(fetchMock) {
  const calls = fetchMock.mock.calls.filter(
    ([url, init]) =>
      url.startsWith(`${BASE_URL}/bugs/?`) && (init.method || "GET") === "GET",
  );
  return calls[calls.length - 1][0];
}

describe("Bug list page", () => {
  it("shows a loading state before the bug list resolves", async () => {
    let resolveList;
    mockApi(
      baseRoutes({
        "GET bugs/": () =>
          new Promise((resolve) => {
            resolveList = resolve;
          }),
      }),
    );

    renderApp("/bugs");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Bug reports" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Loading bugs…")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await screen.findByLabelText("Search bugs");
    expect(await screen.findByText("2 projects available")).toBeInTheDocument();

    resolveList(jsonResponse(listPayload([BUG_ONE])));

    expect(
      await screen.findByText("Login fails on empty password"),
    ).toBeInTheDocument();
  });

  it("lists visible bugs with metadata, badges, links, and report actions", async () => {
    const fetchMock = await openList();

    expect(screen.getByText("1 total")).toBeInTheDocument();
    const table = screen.getByRole("table");
    const row = within(table).getByText("BUG-000007").closest("tr");
    expect(within(row).getByRole("link", { name: "BUG-000007" })).toHaveAttribute(
      "href",
      "/bugs/7",
    );
    expect(
      within(row).getByRole("link", { name: "Login fails on empty password" }),
    ).toHaveAttribute("href", "/bugs/7");
    expect(within(row).getByText("ORBIT")).toBeInTheDocument();
    expect(within(row).getByText("Auth")).toBeInTheDocument();
    expect(within(row).getByText("High")).toBeInTheDocument();
    expect(within(row).getByText("Urgent")).toBeInTheDocument();
    expect(within(row).getByText("New")).toBeInTheDocument();
    expect(within(row).getByText("tess")).toBeInTheDocument();
    expect(within(row).getByText("Feb 10, 2026, 09:30 UTC")).toBeInTheDocument();
    expect(
      within(row).getByRole("link", { name: "View BUG-000007" }),
    ).toHaveAttribute("href", "/bugs/7");

    const reportLinks = screen.getAllByRole("link", { name: "Report Bug" });
    expect(reportLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of reportLinks) {
      expect(link).toHaveAttribute("href", "/bugs/new");
    }
    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: "Bugs" })).toHaveAttribute(
      "href",
      "/bugs",
    );
    expect(within(nav).getByRole("link", { name: "Report Bug" })).toHaveAttribute(
      "href",
      "/bugs/new",
    );

    const listUrl = new URL(lastListUrl(fetchMock));
    expect(listUrl.pathname).toBe("/api/v1/bugs/");
    expect(listUrl.searchParams.get("sort")).toBe("-created_at");
    expect(listUrl.searchParams.get("page")).toBe("1");
    expect(listUrl.searchParams.get("page_size")).toBe("20");
  });

  it("hides reporting links for managers but still shows visible bugs", async () => {
    mockApi(
      baseRoutes({
        "GET auth/me/": jsonResponse({ user: MANAGER }),
      }),
    );
    renderApp("/bugs");

    expect(
      await screen.findByText("Login fails on empty password"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Report Bug" })).not.toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).queryByRole("link", { name: "Report Bug" })).not.toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Bugs" })).toBeInTheDocument();
  });

  it("applies combined search, filters, dates, sort, and page size", async () => {
    const fetchMock = await openList();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Search bugs"), "login crash");
    await user.selectOptions(screen.getByLabelText("Status"), "new");
    await user.selectOptions(screen.getByLabelText("Severity"), "high");
    await user.selectOptions(screen.getByLabelText("Priority"), "urgent");
    await user.selectOptions(screen.getByLabelText("Assignee"), "unassigned");
    await user.selectOptions(screen.getByLabelText("Project"), "1");
    await user.selectOptions(screen.getByLabelText("Module"), "11");
    await user.type(screen.getByLabelText("Created from"), "2026-02-01");
    await user.type(screen.getByLabelText("Created to"), "2026-02-28");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() => {
      const url = new URL(lastListUrl(fetchMock));
      expect(url.searchParams.get("search")).toBe("login crash");
      expect(url.searchParams.get("status")).toBe("new");
      expect(url.searchParams.get("severity")).toBe("high");
      expect(url.searchParams.get("priority")).toBe("urgent");
      expect(url.searchParams.get("assignee")).toBe("unassigned");
      expect(url.searchParams.get("project")).toBe("1");
      expect(url.searchParams.get("module")).toBe("11");
      expect(url.searchParams.get("created_from")).toBe("2026-02-01");
      expect(url.searchParams.get("created_to")).toBe("2026-02-28");
      expect(url.searchParams.get("page")).toBe("1");
    });

    await user.selectOptions(screen.getByLabelText("Sort by"), "priority");
    await waitFor(() => {
      const url = new URL(lastListUrl(fetchMock));
      expect(url.searchParams.get("sort")).toBe("priority");
    });

    await user.selectOptions(screen.getByLabelText("Results per page"), "50");
    await waitFor(() => {
      const url = new URL(lastListUrl(fetchMock));
      expect(url.searchParams.get("page_size")).toBe("50");
      expect(url.searchParams.get("page")).toBe("1");
    });

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => {
      const url = new URL(lastListUrl(fetchMock));
      expect(url.searchParams.get("search")).toBeNull();
      expect(url.searchParams.get("status")).toBeNull();
      expect(url.searchParams.get("project")).toBeNull();
      expect(url.searchParams.get("module")).toBeNull();
      expect(url.searchParams.get("sort")).toBe("-created_at");
      expect(url.searchParams.get("page_size")).toBe("20");
    });
  });

  it("only shows modules for the selected project and clears an invalid module", async () => {
    const fetchMock = await openList();
    const user = userEvent.setup();

    const projectSelect = screen.getByLabelText("Project");
    const moduleSelect = screen.getByLabelText("Module");

    await user.selectOptions(projectSelect, "1");
    expect(within(moduleSelect).getByRole("option", { name: "Auth" })).toBeInTheDocument();
    expect(
      within(moduleSelect).getByRole("option", { name: "Billing" }),
    ).toBeInTheDocument();
    expect(
      within(moduleSelect).queryByRole("option", { name: "Scanner" }),
    ).not.toBeInTheDocument();

    await user.selectOptions(moduleSelect, "11");
    await user.selectOptions(projectSelect, "2");
    expect(moduleSelect).toHaveValue("");
    expect(
      within(moduleSelect).getByRole("option", { name: "Scanner" }),
    ).toBeInTheDocument();
    expect(
      within(moduleSelect).queryByRole("option", { name: "Auth" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => {
      const url = new URL(lastListUrl(fetchMock));
      expect(url.searchParams.get("project")).toBe("2");
      expect(url.searchParams.get("module")).toBeNull();
    });
  });

  it("paginates with previous and next controls using server metadata", async () => {
    const fetchMock = mockApi(
      baseRoutes({
        "GET bugs/": (_init, url) => {
          const parsed = new URL(url);
          if (parsed.searchParams.get("page") === "2") {
            return jsonResponse(
              listPayload([BUG_TWO], {
                count: 21,
                page: 2,
                total_pages: 2,
                next: null,
                previous: 1,
              }),
            );
          }
          return jsonResponse(
            listPayload([BUG_ONE], {
              count: 21,
              page: 1,
              total_pages: 2,
              next: 2,
              previous: null,
            }),
          );
        },
      }),
    );

    renderApp("/bugs");
    expect(
      await screen.findByText("Login fails on empty password"),
    ).toBeInTheDocument();
    expect(screen.getByText("21 total")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(
      await screen.findByText("Scanner crashes on binary input"),
    ).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    const urls = fetchMock.mock.calls
      .filter(([url]) => url.startsWith(`${BASE_URL}/bugs/?`))
      .map(([url]) => url);
    expect(urls[urls.length - 1]).toContain("page=2");

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(
      await screen.findByText("Login fails on empty password"),
    ).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
  });

  it("shows distinct empty states and can clear active filters", async () => {
    const fetchMock = mockApi(
      baseRoutes({
        "GET bugs/": jsonResponse(listPayload([])),
      }),
    );
    renderApp("/bugs");

    expect(
      await screen.findByText("No bugs have been reported yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Report the first bug" }),
    ).toHaveAttribute("href", "/bugs/new");

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search bugs"), "nothing");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(
      await screen.findByText("No bugs match your current search and filters."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Report the first bug" }),
    ).not.toBeInTheDocument();

    const clearButtons = screen.getAllByRole("button", { name: "Clear filters" });
    await user.click(clearButtons[clearButtons.length - 1]);
    await waitFor(() => {
      const url = new URL(lastListUrl(fetchMock));
      expect(url.searchParams.get("search")).toBeNull();
    });
  });

  it("renders an error with retry when loading bugs fails", async () => {
    let attempts = 0;
    mockApi(
      baseRoutes({
        "GET bugs/": () => {
          attempts += 1;
          if (attempts === 1) {
            return apiErrorResponse(500, "server_error", "Server exploded.");
          }
          return jsonResponse(listPayload([BUG_ONE]));
        },
      }),
    );
    renderApp("/bugs");

    expect(await screen.findByText("Server exploded.")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByText("Login fails on empty password"),
    ).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("shows filter option errors with a retry action", async () => {
    let attempts = 0;
    mockApi(
      baseRoutes({
        "GET bugs/filter-options/": () => {
          attempts += 1;
          if (attempts === 1) {
            return apiErrorResponse(500, "server_error", "Options unavailable.");
          }
          return jsonResponse(OPTIONS);
        },
      }),
    );
    renderApp("/bugs");

    expect(await screen.findByText("Options unavailable.")).toBeInTheDocument();
    expect(await screen.findByText("Login fails on empty password")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Retry filter options" }));

    expect(await screen.findByText("2 projects available")).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("displays a flash message passed via navigation state", async () => {
    mockApi(baseRoutes());
    renderApp("/bugs", [
      { pathname: "/bugs", state: { flash: "Bug BUG-000007 reported." } },
    ]);

    expect(await screen.findByText("Bug BUG-000007 reported.")).toBeInTheDocument();
  });
});
