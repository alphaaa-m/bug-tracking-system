import { fireEvent, render, screen, within } from "@testing-library/react";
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

const ADMIN = sessionUser({
  id: 1,
  username: "admin",
  role: "administrator",
  role_display: "Administrator",
});

const DEVELOPER = sessionUser({
  id: 2,
  username: "dev",
  role: "developer",
  role_display: "Developer",
});

const PROJECT = {
  id: 10,
  name: "Bug Tracker",
  description: "Track defects.",
  project_key: "BUG-TRACKER",
  start_date: "2026-01-15",
  end_date: "2026-06-30",
  created_by: 1,
  created_by_username: "admin",
  members_count: 1,
  modules_count: 0,
};

const DETAILS_ROUTES = {
  "GET projects/10/": jsonResponse({ project: PROJECT }),
  "GET projects/10/members/": jsonResponse({ count: 0, results: [] }),
  "GET projects/10/modules/": jsonResponse({ count: 0, results: [] }),
  "GET users/": jsonResponse({ count: 1, results: [ADMIN] }),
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

async function openCreateForm(extraRoutes = {}) {
  const fetchMock = mockApi({
    "GET auth/me/": jsonResponse({ user: ADMIN }),
    ...extraRoutes,
  });
  renderApp("/projects/new");
  await screen.findByRole("heading", { level: 1, name: "Create project" });
  return fetchMock;
}

describe("Project create and edit form", () => {
  it("validates required fields and date ordering on the client", async () => {
    const fetchMock = await openCreateForm();
    const user = userEvent.setup();

    const form = screen.getByRole("region", { name: "Create project" });
    await user.click(within(form).getByRole("button", { name: "Create project" }));

    expect(screen.getByText("Project name is required.")).toBeInTheDocument();
    expect(screen.getByText("Project key is required.")).toBeInTheDocument();
    expect(screen.getByText("Start date is required.")).toBeInTheDocument();

    await user.type(within(form).getByLabelText("Project name"), "Bug Tracker");
    await user.type(within(form).getByLabelText("Project key"), "BUG-TRACKER");
    fireEvent.change(within(form).getByLabelText("Start date"), {
      target: { value: "2026-05-10" },
    });
    fireEvent.change(within(form).getByLabelText("End date (optional)"), {
      target: { value: "2026-05-01" },
    });
    await user.click(within(form).getByRole("button", { name: "Create project" }));

    expect(
      await screen.findByText("End date cannot be earlier than start date."),
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText("Project name"),
    ).toHaveAttribute("aria-invalid", "false");
    expect(
      within(form).getByLabelText("End date (optional)"),
    ).toHaveAttribute("aria-invalid", "true");

    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => init.method === "POST",
    );
    expect(postCalls).toHaveLength(0);
  });

  it("creates a project, sends the CSRF token, and navigates to its details with a flash", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "POST projects/": jsonResponse(
        { message: "Project created successfully.", project: PROJECT },
        201,
      ),
      ...DETAILS_ROUTES,
      "GET projects/10/members/": jsonResponse({
        count: 1,
        results: [
          {
            id: 1,
            project: 10,
            user: ADMIN,
            user_id: 1,
            project_role: "team_lead",
            project_role_display: "Team Lead",
            added_by_username: "admin",
          },
        ],
      }),
    });
    const user = userEvent.setup();

    renderApp("/projects/new");
    await screen.findByRole("heading", { level: 1, name: "Create project" });

    const form = screen.getByRole("region", { name: "Create project" });
    await user.type(within(form).getByLabelText("Project name"), "Bug Tracker");
    await user.type(within(form).getByLabelText("Project key"), "BUG-TRACKER");
    await user.type(
      within(form).getByLabelText("Description"),
      "Track defects.",
    );
    fireEvent.change(within(form).getByLabelText("Start date"), {
      target: { value: "2026-01-15" },
    });
    document.cookie = "csrftoken=project-create-token";

    await user.click(within(form).getByRole("button", { name: "Create project" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Bug Tracker" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Project Bug Tracker created.")).toBeInTheDocument();
    expect(screen.getByText("Jan 15, 2026")).toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => url === `${BASE_URL}/projects/` && init.method === "POST",
    );
    expect(postCall).toBeTruthy();
    const [, init] = postCall;
    expect(init.credentials).toBe("include");
    expect(init.headers["X-CSRFToken"]).toBe("project-create-token");
    expect(JSON.parse(init.body)).toEqual({
      name: "Bug Tracker",
      project_key: "BUG-TRACKER",
      description: "Track defects.",
      start_date: "2026-01-15",
      end_date: null,
    });
  });

  it("displays server-side validation errors without navigating away", async () => {
    await openCreateForm({
      "POST projects/": apiErrorResponse(
        400,
        "validation_error",
        "Request validation failed.",
        {
          project_key: ["A project with this key already exists."],
          end_date: ["End date cannot be earlier than start date."],
        },
      ),
    });
    const user = userEvent.setup();

    const form = screen.getByRole("region", { name: "Create project" });
    await user.type(within(form).getByLabelText("Project name"), "Bug Tracker");
    await user.type(within(form).getByLabelText("Project key"), "BUG-TRACKER");
    fireEvent.change(within(form).getByLabelText("Start date"), {
      target: { value: "2026-01-15" },
    });
    await user.click(within(form).getByRole("button", { name: "Create project" }));

    expect(
      await screen.findByText("A project with this key already exists."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("End date cannot be earlier than start date."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Create project" }),
    ).toBeInTheDocument();
    expect(
      within(form).getByLabelText("Project key"),
    ).toHaveAttribute("aria-invalid", "true");
  });

  it("displays a form-level error when the backend fails without field details", async () => {
    await openCreateForm({
      "POST projects/": apiErrorResponse(
        500,
        "server_error",
        "Unable to save the project right now.",
      ),
    });
    const user = userEvent.setup();

    const form = screen.getByRole("region", { name: "Create project" });
    await user.type(within(form).getByLabelText("Project name"), "Bug Tracker");
    await user.type(within(form).getByLabelText("Project key"), "BUG-TRACKER");
    fireEvent.change(within(form).getByLabelText("Start date"), {
      target: { value: "2026-01-15" },
    });
    await user.click(within(form).getByRole("button", { name: "Create project" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to save the project right now.",
    );
  });

  it("loads an existing project into the edit form and submits a PATCH", async () => {
    let projectFetches = 0;
    const updatedProject = { ...PROJECT, name: "Bug Tracker Pro" };
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET projects/10/": () => {
        projectFetches += 1;
        return jsonResponse({
          project: projectFetches === 1 ? PROJECT : updatedProject,
        });
      },
      "PATCH projects/10/": jsonResponse({
        message: "Project updated successfully.",
        project: updatedProject,
      }),
      "GET projects/10/members/": jsonResponse({ count: 0, results: [] }),
      "GET projects/10/modules/": jsonResponse({ count: 0, results: [] }),
      "GET users/": jsonResponse({ count: 1, results: [ADMIN] }),
    });
    const user = userEvent.setup();

    renderApp("/projects/10/edit");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Edit project" }),
    ).toBeInTheDocument();
    const form = screen.getByRole("region", { name: "Edit project" });
    expect(within(form).getByLabelText("Project name")).toHaveValue("Bug Tracker");
    expect(within(form).getByLabelText("Project key")).toHaveValue("BUG-TRACKER");
    expect(within(form).getByLabelText("Description")).toHaveValue(
      "Track defects.",
    );
    expect(within(form).getByLabelText("Start date")).toHaveValue("2026-01-15");
    expect(within(form).getByLabelText("End date (optional)")).toHaveValue(
      "2026-06-30",
    );

    const nameInput = within(form).getByLabelText("Project name");
    await user.clear(nameInput);
    await user.type(nameInput, "Bug Tracker Pro");
    document.cookie = "csrftoken=project-edit-token";
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Bug Tracker Pro" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Project Bug Tracker Pro updated.")).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/projects/10/` && init.method === "PATCH",
    );
    expect(patchCall).toBeTruthy();
    expect(patchCall[1].headers["X-CSRFToken"]).toBe("project-edit-token");
    expect(JSON.parse(patchCall[1].body)).toEqual({
      name: "Bug Tracker Pro",
      project_key: "BUG-TRACKER",
      description: "Track defects.",
      start_date: "2026-01-15",
      end_date: "2026-06-30",
    });
  });

  it("shows an edit load error with a working retry", async () => {
    let projectFetches = 0;
    mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET projects/10/": () => {
        projectFetches += 1;
        if (projectFetches === 1) {
          return apiErrorResponse(500, "server_error", "Project could not be loaded.");
        }
        return jsonResponse({ project: PROJECT });
      },
    });
    const user = userEvent.setup();

    renderApp("/projects/10/edit");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Project could not be loaded.",
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Edit project" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Project name")).toHaveValue("Bug Tracker");
    expect(projectFetches).toBe(2);
  });

  it("blocks non-administrators from project create and edit routes", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: DEVELOPER }),
    });

    const { unmount } = renderApp("/projects/new");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Access denied" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Create project" }),
    ).not.toBeInTheDocument();
    unmount();

    renderApp("/projects/10/edit");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Access denied" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Edit project" }),
    ).not.toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(([url]) => url === `${BASE_URL}/auth/me/`)).toBe(
      true,
    );
  });
});
