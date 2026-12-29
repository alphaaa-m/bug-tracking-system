import { render, screen, within } from "@testing-library/react";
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
  email: "admin@example.com",
  first_name: "Ada",
  last_name: "Admin",
  role: "administrator",
  role_display: "Administrator",
});

const BOB = sessionUser({
  id: 2,
  username: "bob",
  email: "bob@example.com",
  first_name: "Bob",
  last_name: "Builder",
  role: "developer",
  role_display: "Developer",
});

const CAROL = sessionUser({
  id: 3,
  username: "carol",
  email: "carol@example.com",
  first_name: "Carol",
  last_name: "Coder",
  role: "tester",
  role_display: "Tester",
});

const DAVE = sessionUser({
  id: 4,
  username: "dave",
  email: "dave@example.com",
  role: "manager",
  role_display: "Manager",
  is_active: false,
});

const DEVELOPER_USER = sessionUser({
  id: 2,
  username: "bob",
  email: "bob@example.com",
  first_name: "Bob",
  last_name: "Builder",
  role: "developer",
  role_display: "Developer",
});

const PROJECT = {
  id: 10,
  name: "Bug Tracker",
  description: "Track defects across teams.",
  project_key: "BUG-TRACKER",
  start_date: "2026-01-15",
  end_date: "2026-06-30",
  created_by: 1,
  created_by_username: "admin",
  members_count: 2,
  modules_count: 1,
};

const BOB_MEMBERSHIP = {
  id: 11,
  project: 10,
  user: BOB,
  user_id: 2,
  project_role: "developer",
  project_role_display: "Developer",
  added_by: { id: 1, username: "admin", role: "administrator" },
  added_by_username: "admin",
  created_at: "2026-01-16T10:00:00Z",
};

const ADMIN_MEMBERSHIP = {
  id: 10,
  project: 10,
  user: ADMIN,
  user_id: 1,
  project_role: "team_lead",
  project_role_display: "Team Lead",
  added_by: { id: 1, username: "admin", role: "administrator" },
  added_by_username: "admin",
  created_at: "2026-01-15T10:00:00Z",
};

const MODULE = {
  id: 5,
  project: 10,
  name: "Auth",
  description: "Authentication module.",
  created_by: 1,
  created_by_username: "admin",
  created_at: "2026-01-17T10:00:00Z",
  updated_at: "2026-01-17T10:00:00Z",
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

function detailsRoutes(overrides = {}) {
  return {
    "GET projects/10/": jsonResponse({ project: PROJECT }),
    "GET projects/10/members/": jsonResponse({
      count: 2,
      results: [ADMIN_MEMBERSHIP, BOB_MEMBERSHIP],
    }),
    "GET projects/10/modules/": jsonResponse({ count: 1, results: [MODULE] }),
    ...overrides,
  };
}

async function openDetailsAsAdmin(overrides = {}) {
  const fetchMock = mockApi({
    "GET auth/me/": jsonResponse({ user: ADMIN }),
    "GET users/": jsonResponse({
      count: 4,
      results: [ADMIN, BOB, CAROL, DAVE],
    }),
    ...detailsRoutes(overrides),
  });

  renderApp("/projects/10");
  await screen.findByRole("heading", { level: 1, name: "Bug Tracker" });
  await screen.findByText("bob@example.com");
  return fetchMock;
}

describe("Project details page", () => {
  it("displays project info, members, and modules for an administrator", async () => {
    const fetchMock = await openDetailsAsAdmin();

    expect(screen.getAllByText("BUG-TRACKER")).toHaveLength(2);
    expect(screen.getByText("Track defects across teams.")).toBeInTheDocument();
    expect(screen.getByText("Jan 15, 2026")).toBeInTheDocument();
    expect(screen.getByText("Jun 30, 2026")).toBeInTheDocument();
    expect(screen.getAllByText("admin").length).toBeGreaterThan(0);

    expect(screen.getByRole("link", { name: "Edit project" })).toHaveAttribute(
      "href",
      "/projects/10/edit",
    );
    expect(screen.getByRole("link", { name: "Back to projects" })).toHaveAttribute(
      "href",
      "/projects",
    );

    const membersPanel = screen.getByRole("region", { name: "Project members" });
    expect(within(membersPanel).getByText("2 total")).toBeInTheDocument();
    expect(within(membersPanel).getByText("bob")).toBeInTheDocument();
    expect(within(membersPanel).getByText("Bob Builder")).toBeInTheDocument();
    expect(within(membersPanel).getByText("bob@example.com")).toBeInTheDocument();
    expect(within(membersPanel).getAllByText("Developer").length).toBeGreaterThan(0);
    expect(within(membersPanel).getAllByText("Team Lead").length).toBeGreaterThan(0);

    const modulesPanel = screen.getByRole("region", { name: "Project modules" });
    expect(within(modulesPanel).getByText("1 total")).toBeInTheDocument();
    expect(within(modulesPanel).getByText("Auth")).toBeInTheDocument();
    expect(within(modulesPanel).getByText("Authentication module.")).toBeInTheDocument();

    const addMemberForm = screen.getByRole("form", { name: "Add project member" });
    const userSelect = within(addMemberForm).getByLabelText("User");
    expect(within(userSelect).queryByText(/bob/i)).not.toBeInTheDocument();
    expect(within(userSelect).queryByText(/dave/i)).not.toBeInTheDocument();
    expect(within(userSelect).getByText(/Carol Coder \(carol\)/)).toBeInTheDocument();

    expect(fetchMock.mock.calls.some(([url]) => url === `${BASE_URL}/users/`)).toBe(
      true,
    );
  });

  it("is read-only for project members who are not administrators", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: DEVELOPER_USER }),
      ...detailsRoutes(),
    });

    renderApp("/projects/10");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Bug Tracker" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("bob@example.com")).toBeInTheDocument();
    expect(screen.getByText("Authentication module.")).toBeInTheDocument();

    expect(
      screen.queryByRole("link", { name: "Edit project" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: "Add project member" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Remove / }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Edit module/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Delete module/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add module" }),
    ).not.toBeInTheDocument();

    expect(fetchMock.mock.calls.some(([url]) => url === `${BASE_URL}/users/`)).toBe(
      false,
    );
  });

  it("shows empty states when there are no members or modules", async () => {
    mockApi({
      "GET auth/me/": jsonResponse({ user: DEVELOPER_USER }),
      "GET projects/10/": jsonResponse({ project: PROJECT }),
      "GET projects/10/members/": jsonResponse({ count: 0, results: [] }),
      "GET projects/10/modules/": jsonResponse({ count: 0, results: [] }),
    });

    renderApp("/projects/10");

    expect(
      await screen.findByText("No members have been added to this project yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No modules have been added to this project yet."),
    ).toBeInTheDocument();
  });

  it("adds an active user to the project as a member", async () => {
    const createdMembership = {
      id: 12,
      project: 10,
      user: CAROL,
      user_id: 3,
      project_role: "tester",
      project_role_display: "Tester",
      added_by: { id: 1, username: "admin", role: "administrator" },
      added_by_username: "admin",
      created_at: "2026-01-18T10:00:00Z",
    };
    const fetchMock = await openDetailsAsAdmin({
      "POST projects/10/members/": jsonResponse(
        { message: "Project member added successfully.", member: createdMembership },
        201,
      ),
    });
    const user = userEvent.setup();

    const form = screen.getByRole("form", { name: "Add project member" });
    await user.selectOptions(within(form).getByLabelText("User"), "3");
    await user.selectOptions(within(form).getByLabelText("Project role"), "tester");
    document.cookie = "csrftoken=member-add-token";
    await user.click(within(form).getByRole("button", { name: "Add member" }));

    expect(await screen.findByText("Member carol added.")).toBeInTheDocument();
    expect(screen.getByText("carol@example.com")).toBeInTheDocument();
    expect(screen.getByText("3 total")).toBeInTheDocument();
    expect(within(form).getByLabelText("Project role")).toHaveValue("member");
    expect(
      within(within(form).getByLabelText("User")).queryByText(/Carol/i),
    ).not.toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/projects/10/members/` && init.method === "POST",
    );
    expect(postCall).toBeTruthy();
    expect(postCall[1].headers["X-CSRFToken"]).toBe("member-add-token");
    expect(JSON.parse(postCall[1].body)).toEqual({
      user: 3,
      project_role: "tester",
    });
  });

  it("validates the add-member form and reports duplicate member errors", async () => {
    await openDetailsAsAdmin({
      "POST projects/10/members/": apiErrorResponse(
        400,
        "validation_error",
        "Request validation failed.",
        { user: ["This user is already a member of this project."] },
      ),
    });
    const user = userEvent.setup();

    const form = screen.getByRole("form", { name: "Add project member" });
    await user.click(within(form).getByRole("button", { name: "Add member" }));
    expect(screen.getByText("Select a user to add.")).toBeInTheDocument();

    await user.selectOptions(within(form).getByLabelText("User"), "3");
    await user.click(within(form).getByRole("button", { name: "Add member" }));

    expect(
      await screen.findByText("This user is already a member of this project."),
    ).toBeInTheDocument();
    expect(screen.getByText("2 total")).toBeInTheDocument();
  });

  it("removes a member only after confirmation and keeps the user account", async () => {
    const fetchMock = await openDetailsAsAdmin({
      "DELETE projects/10/members/2/": jsonResponse({
        message: "Project member bob removed successfully.",
      }),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Remove bob" }));
    let dialog = screen.getByRole("dialog", { name: "Remove project member" });
    expect(dialog).toHaveTextContent(/user account will not be deleted/i);

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("dialog", { name: "Remove project member" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("bob@example.com")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove bob" }));
    dialog = screen.getByRole("dialog", { name: "Remove project member" });
    document.cookie = "csrftoken=member-remove-token";
    await user.click(
      within(dialog).getByRole("button", { name: "Remove member" }),
    );

    expect(await screen.findByText("Member bob removed.")).toBeInTheDocument();
    expect(screen.queryByText("bob@example.com")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Remove project member" }),
    ).not.toBeInTheDocument();
    const membersPanel = screen.getByRole("region", { name: "Project members" });
    expect(within(membersPanel).getByText("1 total")).toBeInTheDocument();

    const deleteCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/projects/10/members/2/` &&
        init.method === "DELETE",
    );
    expect(deleteCall).toBeTruthy();
    expect(deleteCall[1].headers["X-CSRFToken"]).toBe("member-remove-token");
  });

  it("reports an error when removing a member is rejected", async () => {
    await openDetailsAsAdmin({
      "DELETE projects/10/members/2/": apiErrorResponse(
        404,
        "not_found",
        "Project member not found.",
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Remove bob" }));
    const dialog = screen.getByRole("dialog", { name: "Remove project member" });
    await user.click(
      within(dialog).getByRole("button", { name: "Remove member" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Project member not found.",
    );
    expect(screen.getByText("bob@example.com")).toBeInTheDocument();
    expect(screen.getByText("2 total")).toBeInTheDocument();
  });

  it("creates a module and validates its name on the client", async () => {
    const createdModule = {
      id: 6,
      project: 10,
      name: "Reports",
      description: "Reporting module.",
      created_by: 1,
      created_by_username: "admin",
    };
    const fetchMock = await openDetailsAsAdmin({
      "POST projects/10/modules/": jsonResponse(
        { message: "Module created successfully.", module: createdModule },
        201,
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Add module" }));
    let form = screen.getByRole("region", { name: "Create module" });
    await user.click(within(form).getByRole("button", { name: "Create module" }));
    expect(screen.getByText("Module name is required.")).toBeInTheDocument();

    await user.type(within(form).getByLabelText("Module name"), "Reports");
    await user.type(
      within(form).getByLabelText("Description"),
      "Reporting module.",
    );
    document.cookie = "csrftoken=module-create-token";
    await user.click(within(form).getByRole("button", { name: "Create module" }));

    expect(await screen.findByText("Module Reports created.")).toBeInTheDocument();
    expect(screen.getByText("Reports")).toBeInTheDocument();
    const modulesPanel = screen.getByRole("region", { name: "Project modules" });
    expect(within(modulesPanel).getByText("2 total")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Create module" }),
    ).not.toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/projects/10/modules/` && init.method === "POST",
    );
    expect(postCall).toBeTruthy();
    expect(postCall[1].headers["X-CSRFToken"]).toBe("module-create-token");
    expect(JSON.parse(postCall[1].body)).toEqual({
      name: "Reports",
      description: "Reporting module.",
    });
  });

  it("displays module validation errors returned by the backend", async () => {
    await openDetailsAsAdmin({
      "POST projects/10/modules/": apiErrorResponse(
        400,
        "validation_error",
        "Request validation failed.",
        { name: ["A module with this name already exists in this project."] },
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Add module" }));
    const form = screen.getByRole("region", { name: "Create module" });
    await user.type(within(form).getByLabelText("Module name"), "auth");
    await user.click(within(form).getByRole("button", { name: "Create module" }));

    expect(
      await screen.findByText("A module with this name already exists in this project."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Create module" }),
    ).toBeInTheDocument();
  });

  it("edits a module through the inline form", async () => {
    const updatedModule = { ...MODULE, name: "Authentication" };
    const fetchMock = await openDetailsAsAdmin({
      "PATCH projects/10/modules/5/": jsonResponse({
        message: "Module updated successfully.",
        module: updatedModule,
      }),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Edit module Auth" }));
    const form = screen.getByRole("region", { name: "Edit module: Auth" });
    expect(within(form).getByLabelText("Module name")).toHaveValue("Auth");
    expect(within(form).getByLabelText("Description")).toHaveValue(
      "Authentication module.",
    );

    const nameInput = within(form).getByLabelText("Module name");
    await user.clear(nameInput);
    await user.type(nameInput, "Authentication");
    document.cookie = "csrftoken=module-edit-token";
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Module Authentication updated.")).toBeInTheDocument();
    expect(screen.getByText("Authentication")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: /Edit module/i }),
    ).not.toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/projects/10/modules/5/` &&
        init.method === "PATCH",
    );
    expect(patchCall).toBeTruthy();
    expect(patchCall[1].headers["X-CSRFToken"]).toBe("module-edit-token");
    expect(JSON.parse(patchCall[1].body)).toEqual({
      name: "Authentication",
      description: "Authentication module.",
    });
  });

  it("deletes a module only after confirmation", async () => {
    let deleteCalls = 0;
    const fetchMock = await openDetailsAsAdmin({
      "DELETE projects/10/modules/5/": () => {
        deleteCalls += 1;
        return jsonResponse({ message: "Module deleted successfully." });
      },
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Delete module Auth" }));
    let dialog = screen.getByRole("dialog", { name: "Delete module" });
    expect(dialog).toHaveTextContent(/Delete module "Auth"/);

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: "Delete module" }),
    ).not.toBeInTheDocument();
    expect(deleteCalls).toBe(0);

    await user.click(screen.getByRole("button", { name: "Delete module Auth" }));
    dialog = screen.getByRole("dialog", { name: "Delete module" });
    document.cookie = "csrftoken=module-delete-token";
    await user.click(within(dialog).getByRole("button", { name: "Delete module" }));

    expect(await screen.findByText("Module Auth deleted.")).toBeInTheDocument();
    expect(
      screen.getByText("No modules have been added to this project yet."),
    ).toBeInTheDocument();
    expect(deleteCalls).toBe(1);

    const deleteCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/projects/10/modules/5/` &&
        init.method === "DELETE",
    );
    expect(deleteCall[1].headers["X-CSRFToken"]).toBe("module-delete-token");
  });

  it("shows an unavailable state for missing or unauthorized projects and supports retry", async () => {
    let projectCalls = 0;
    mockApi({
      "GET auth/me/": jsonResponse({ user: DEVELOPER_USER }),
      "GET projects/10/": () => {
        projectCalls += 1;
        if (projectCalls === 1) {
          return apiErrorResponse(404, "not_found", "Project not found.");
        }
        return jsonResponse({ project: PROJECT });
      },
      "GET projects/10/members/": jsonResponse({ count: 0, results: [] }),
      "GET projects/10/modules/": jsonResponse({ count: 0, results: [] }),
    });
    const user = userEvent.setup();

    renderApp("/projects/10");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Project unavailable" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Project not found.");
    expect(screen.queryByText("Track defects across teams.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Bug Tracker" }),
    ).toBeInTheDocument();
    expect(projectCalls).toBe(2);
  });

  it("shows the project-created flash message passed via navigation state", async () => {
    mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET users/": jsonResponse({ count: 1, results: [ADMIN] }),
      ...detailsRoutes(),
    });

    render(
      <MemoryRouter
        initialEntries={[
          { pathname: "/projects/10", state: { flash: "Project Bug Tracker created." } },
        ]}
      >
        <App />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText("Project Bug Tracker created."),
    ).toBeInTheDocument();
  });
});
