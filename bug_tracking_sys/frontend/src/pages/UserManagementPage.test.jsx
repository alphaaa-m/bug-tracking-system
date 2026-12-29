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
} from "../test/apiMocks.js";

const ADMIN = {
  id: 1,
  username: "admin",
  email: "admin@example.com",
  first_name: "Ada",
  last_name: "Admin",
  role: "administrator",
  role_display: "Administrator",
  is_active: true,
};

const BOB = {
  id: 2,
  username: "bob",
  email: "bob@example.com",
  first_name: "Bob",
  last_name: "Builder",
  role: "developer",
  role_display: "Developer",
  is_active: true,
};

const CAROL = {
  id: 3,
  username: "carol",
  email: "carol@example.com",
  first_name: "Carol",
  last_name: "Coder",
  role: "tester",
  role_display: "Tester",
  is_active: false,
};

const USERS_PAYLOAD = { count: 3, results: [ADMIN, BOB, CAROL] };

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

afterEach(() => {
  clearCookies();
  localStorage.clear();
  sessionStorage.clear();
});

function renderAdminPage() {
  return render(
    <MemoryRouter initialEntries={["/admin/users"]}>
      <App />
    </MemoryRouter>,
  );
}

async function openAdminPage(extraRoutes = {}) {
  const fetchMock = mockApi({
    "GET auth/me/": jsonResponse({ user: ADMIN }),
    "GET users/": jsonResponse(USERS_PAYLOAD),
    ...extraRoutes,
  });
  renderAdminPage();
  await screen.findByRole("heading", { level: 1, name: "User Management" });
  await screen.findByText("bob@example.com");
  return fetchMock;
}

function rowFor(email) {
  return screen.getByText(email).closest("tr");
}

describe("Administrator user management page", () => {
  it("loads and displays users, roles, statuses, and disables self-deactivation", async () => {
    const fetchMock = await openAdminPage();

    expect(screen.getByText("3 total")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(4);

    const adminRow = rowFor("admin@example.com");
    expect(within(adminRow).getByText("admin")).toBeInTheDocument();
    expect(within(adminRow).getByText("You")).toBeInTheDocument();
    expect(within(adminRow).getByText("Administrator")).toBeInTheDocument();
    expect(within(adminRow).getByRole("button", { name: "Deactivate admin" })).toBeDisabled();
    expect(within(adminRow).getByRole("button", { name: "Edit admin" })).toBeEnabled();

    const bobRow = rowFor("bob@example.com");
    expect(within(bobRow).getByText("Bob Builder")).toBeInTheDocument();
    expect(within(bobRow).getByText("Developer")).toBeInTheDocument();
    expect(within(bobRow).getByText("Active")).toBeInTheDocument();
    expect(within(bobRow).getByRole("button", { name: "Deactivate bob" })).toBeEnabled();

    const carolRow = rowFor("carol@example.com");
    expect(within(carolRow).getByText("Tester")).toBeInTheDocument();
    expect(within(carolRow).getByText("Deactivated")).toBeInTheDocument();
    expect(within(carolRow).getByRole("button", { name: "Activate carol" })).toBeEnabled();

    const usersCall = fetchMock.mock.calls.find(([url]) => url === `${BASE_URL}/users/`);
    expect(usersCall).toBeTruthy();
    expect(usersCall[1].method).toBe("GET");
    expect(usersCall[1].credentials).toBe("include");
  });

  it("creates a user with the selected role and sends a CSRF token", async () => {
    const createdUser = {
      id: 4,
      username: "dave",
      email: "dave@example.com",
      first_name: "Dave",
      last_name: "Debugger",
      role: "developer",
      role_display: "Developer",
      is_active: true,
    };
    const fetchMock = await openAdminPage({
      "POST users/": jsonResponse(
        { message: "User created successfully.", user: createdUser },
        201,
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Create user" }));
    const form = screen.getByRole("region", { name: "Create user" });

    await user.type(within(form).getByLabelText("Username"), "dave");
    await user.type(within(form).getByLabelText("Email"), "dave@example.com");
    await user.type(within(form).getByLabelText("First name"), "Dave");
    await user.type(within(form).getByLabelText("Last name"), "Debugger");
    await user.selectOptions(within(form).getByLabelText("Role"), "developer");
    await user.type(within(form).getByLabelText("Password"), "Str0ng!Passw0rd");
    document.cookie = "csrftoken=create-csrf-token";

    await user.click(within(form).getByRole("button", { name: "Create user" }));

    expect(await screen.findByText("User dave created.")).toBeInTheDocument();
    expect(screen.getByText("4 total")).toBeInTheDocument();
    expect(rowFor("dave@example.com")).toBeTruthy();
    expect(within(rowFor("dave@example.com")).getByText("Dave Debugger")).toBeInTheDocument();
    expect(within(rowFor("dave@example.com")).getByText("Developer")).toBeInTheDocument();
    expect(within(rowFor("dave@example.com")).getByText("Active")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Create user" })).not.toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => url === `${BASE_URL}/users/` && init.method === "POST",
    );
    expect(postCall).toBeTruthy();
    const [, init] = postCall;
    expect(init.credentials).toBe("include");
    expect(init.headers["X-CSRFToken"]).toBe("create-csrf-token");
    expect(JSON.parse(init.body)).toEqual({
      username: "dave",
      email: "dave@example.com",
      first_name: "Dave",
      last_name: "Debugger",
      role: "developer",
      password: "Str0ng!Passw0rd",
    });
  });

  it("validates create form fields on the client before submitting", async () => {
    const fetchMock = await openAdminPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Create user" }));
    const form = screen.getByRole("region", { name: "Create user" });

    await user.click(within(form).getByRole("button", { name: "Create user" }));
    expect(screen.getByText("Username is required.")).toBeInTheDocument();
    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();

    await user.type(within(form).getByLabelText("Username"), "dave");
    await user.type(within(form).getByLabelText("Email"), "not-an-email");
    await user.type(within(form).getByLabelText("Password"), "Str0ng!Passw0rd");
    await user.click(within(form).getByRole("button", { name: "Create user" }));

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.queryByText("Username is required.")).not.toBeInTheDocument();

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]) => url === `${BASE_URL}/users/` && init.method === "POST",
    );
    expect(postCalls).toHaveLength(0);
  });

  it("displays server-side validation errors returned when creating a user", async () => {
    await openAdminPage({
      "POST users/": apiErrorResponse(
        400,
        "validation_error",
        "Request validation failed.",
        {
          username: ["A user with that username already exists."],
          email: ["Enter a valid email address."],
        },
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Create user" }));
    const form = screen.getByRole("region", { name: "Create user" });

    await user.type(within(form).getByLabelText("Username"), "bob");
    await user.type(within(form).getByLabelText("Email"), "new@example.com");
    await user.type(within(form).getByLabelText("Password"), "Str0ng!Passw0rd");
    await user.click(within(form).getByRole("button", { name: "Create user" }));

    expect(
      await screen.findByText("A user with that username already exists."),
    ).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Create user" })).toBeInTheDocument();
    expect(screen.queryByText(/created\.$/)).not.toBeInTheDocument();
  });

  it("edits a user without overwriting the password when the password field is blank", async () => {
    const updatedBob = {
      ...BOB,
      email: "bob.new@example.com",
      role: "team_lead",
      role_display: "Team Lead",
    };
    const fetchMock = await openAdminPage({
      "PATCH users/2/": jsonResponse({
        message: "User updated successfully.",
        user: updatedBob,
      }),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Edit bob" }));
    const form = screen.getByRole("region", { name: "Edit user: bob" });

    expect(within(form).getByLabelText("Username")).toHaveValue("bob");
    expect(within(form).getByLabelText("Email")).toHaveValue("bob@example.com");
    expect(within(form).getByLabelText("First name")).toHaveValue("Bob");
    expect(within(form).getByLabelText("Last name")).toHaveValue("Builder");
    expect(within(form).getByLabelText("Role")).toHaveValue("developer");
    expect(within(form).getByLabelText("Password")).toHaveValue("");

    const emailInput = within(form).getByLabelText("Email");
    await user.clear(emailInput);
    await user.type(emailInput, "bob.new@example.com");
    await user.selectOptions(within(form).getByLabelText("Role"), "team_lead");
    document.cookie = "csrftoken=edit-csrf-token";

    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("User bob updated.")).toBeInTheDocument();
    expect(rowFor("bob.new@example.com")).toBeTruthy();
    expect(within(rowFor("bob.new@example.com")).getByText("Team Lead")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /edit user/i })).not.toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([url, init]) => url === `${BASE_URL}/users/2/` && init.method === "PATCH",
    );
    expect(patchCall).toBeTruthy();
    const [, init] = patchCall;
    expect(init.headers["X-CSRFToken"]).toBe("edit-csrf-token");
    const body = JSON.parse(init.body);
    expect(body).toEqual({
      username: "bob",
      email: "bob.new@example.com",
      first_name: "Bob",
      last_name: "Builder",
      role: "team_lead",
    });
    expect(body).not.toHaveProperty("password");
  });

  it("deactivates and reactivates another user", async () => {
    const fetchMock = await openAdminPage({
      "POST users/2/deactivate/": jsonResponse({
        message: "User deactivated successfully.",
        user: { ...BOB, is_active: false },
      }),
      "POST users/2/activate/": jsonResponse({
        message: "User activated successfully.",
        user: { ...BOB, is_active: true },
      }),
    });
    const user = userEvent.setup();
    document.cookie = "csrftoken=toggle-csrf-token";

    await user.click(screen.getByRole("button", { name: "Deactivate bob" }));

    expect(await screen.findByText("User bob deactivated.")).toBeInTheDocument();
    expect(within(rowFor("bob@example.com")).getByText("Deactivated")).toBeInTheDocument();
    expect(within(rowFor("bob@example.com")).getByRole("button", { name: "Activate bob" })).toBeEnabled();
    expect(
      within(rowFor("bob@example.com")).queryByRole("button", { name: "Deactivate bob" }),
    ).not.toBeInTheDocument();

    const deactivateCall = fetchMock.mock.calls.find(
      ([url, init]) => url === `${BASE_URL}/users/2/deactivate/` && init.method === "POST",
    );
    expect(deactivateCall).toBeTruthy();
    expect(deactivateCall[1].headers["X-CSRFToken"]).toBe("toggle-csrf-token");

    await user.click(screen.getByRole("button", { name: "Activate bob" }));

    expect(await screen.findByText("User bob activated.")).toBeInTheDocument();
    expect(within(rowFor("bob@example.com")).getByText("Active")).toBeInTheDocument();
    expect(within(rowFor("bob@example.com")).getByRole("button", { name: "Deactivate bob" })).toBeEnabled();

    const activateCall = fetchMock.mock.calls.find(
      ([url, init]) => url === `${BASE_URL}/users/2/activate/` && init.method === "POST",
    );
    expect(activateCall).toBeTruthy();
    expect(activateCall[1].headers["X-CSRFToken"]).toBe("toggle-csrf-token");
  });

  it("shows the backend error when an activation change is rejected", async () => {
    await openAdminPage({
      "POST users/2/deactivate/": apiErrorResponse(
        400,
        "validation_error",
        "Request validation failed.",
        { detail: ["At least one active administrator account must remain."] },
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Deactivate bob" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "At least one active administrator account must remain.",
    );
    expect(within(rowFor("bob@example.com")).getByText("Active")).toBeInTheDocument();
    expect(
      within(rowFor("bob@example.com")).getByRole("button", { name: "Deactivate bob" }),
    ).toBeEnabled();
  });

  it("shows a load error with a working retry when users cannot be fetched", async () => {
    let listCalls = 0;
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: ADMIN }),
      "GET users/": () => {
        listCalls += 1;
        if (listCalls === 1) {
          return apiErrorResponse(500, "server_error", "Unable to load users right now.");
        }
        return jsonResponse(USERS_PAYLOAD);
      },
    });
    const user = userEvent.setup();
    renderAdminPage();

    await screen.findByRole("heading", { level: 1, name: "User Management" });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load users right now.",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("bob@example.com")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(listCalls).toBe(2);
    expect(
      fetchMock.mock.calls.filter(([url]) => url === `${BASE_URL}/users/`),
    ).toHaveLength(2);
  });
});
