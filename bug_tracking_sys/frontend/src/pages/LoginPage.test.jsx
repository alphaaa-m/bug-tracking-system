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
  unauthenticatedResponse,
} from "../test/apiMocks.js";

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

afterEach(() => {
  clearCookies();
  localStorage.clear();
  sessionStorage.clear();
});

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <App />
    </MemoryRouter>,
  );
}

async function waitForLoginForm() {
  return screen.findByRole("heading", { level: 1, name: "Log in" });
}

async function fillAndSubmit(identifier, password) {
  const user = userEvent.setup();
  if (identifier) {
    await user.type(screen.getByLabelText("Username or email"), identifier);
  }
  if (password) {
    await user.type(screen.getByLabelText("Password"), password);
  }
  await user.click(screen.getByRole("button", { name: "Log in" }));
  return user;
}

describe("Login page", () => {
  it("renders the login form and validates required fields before calling the API", async () => {
    const fetchMock = mockApi({ "GET auth/me/": unauthenticatedResponse() });
    const user = userEvent.setup();

    renderLogin();
    await waitForLoginForm();

    expect(screen.getByLabelText("Username or email")).toHaveAttribute(
      "autocomplete",
      "username",
    );
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(screen.getByText("Username or email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(screen.getByLabelText("Username or email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("logs in with username, sends CSRF headers, and opens the role dashboard", async () => {
    const user = sessionUser({ role: "tester", username: "alice" });
    const fetchMock = mockApi({
      "GET auth/me/": unauthenticatedResponse(),
      "GET auth/csrf/": jsonResponse({ csrfToken: "login-csrf-token" }),
      "POST auth/login/": jsonResponse({ message: "Login successful.", user }),
    });

    renderLogin();
    await waitForLoginForm();
    await fillAndSubmit("alice", "StrongPass123!");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Tester Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Welcome,/)).toHaveTextContent("alice");

    const loginCall = fetchMock.mock.calls.find(([url]) => url === `${BASE_URL}/auth/login/`);
    expect(loginCall).toBeTruthy();
    const [, init] = loginCall;
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.headers["X-CSRFToken"]).toBe("login-csrf-token");
    expect(JSON.parse(init.body)).toEqual({
      identifier: "alice",
      password: "StrongPass123!",
    });

    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("alice")).toBeInTheDocument();
    expect(within(banner).getByText("Tester")).toBeInTheDocument();
    expect(within(banner).getByRole("button", { name: "Logout" })).toBeInTheDocument();

    const nav = within(banner).getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard/tester",
    );
    expect(within(nav).queryByRole("link", { name: /user management/i })).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("accepts an email address as the login identifier", async () => {
    const user = sessionUser({
      role: "developer",
      username: "devuser",
      email: "devuser@example.com",
    });
    const fetchMock = mockApi({
      "GET auth/me/": unauthenticatedResponse(),
      "GET auth/csrf/": jsonResponse({ csrfToken: "email-csrf" }),
      "POST auth/login/": jsonResponse({ message: "Login successful.", user }),
    });

    renderLogin();
    await waitForLoginForm();
    await fillAndSubmit("  devuser@example.com  ", "StrongPass123!");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Developer Dashboard" }),
    ).toBeInTheDocument();

    const loginCall = fetchMock.mock.calls.find(([url]) => url === `${BASE_URL}/auth/login/`);
    expect(JSON.parse(loginCall[1].body)).toEqual({
      identifier: "devuser@example.com",
      password: "StrongPass123!",
    });
  });

  it("shows a consistent error for invalid credentials and remains on the login page", async () => {
    mockApi({
      "GET auth/me/": unauthenticatedResponse(),
      "GET auth/csrf/": jsonResponse({ csrfToken: "csrf-token" }),
      "POST auth/login/": apiErrorResponse(
        401,
        "invalid_credentials",
        "Invalid username/email or password.",
      ),
    });

    renderLogin();
    await waitForLoginForm();
    await fillAndSubmit("alice", "WrongPassword1!");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid username/email or password.");
    expect(screen.getByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /dashboard/i })).not.toBeInTheDocument();
  });

  it("shows the deactivated-account error returned by the backend", async () => {
    mockApi({
      "GET auth/me/": unauthenticatedResponse(),
      "GET auth/csrf/": jsonResponse({ csrfToken: "csrf-token" }),
      "POST auth/login/": apiErrorResponse(
        403,
        "account_deactivated",
        "This account has been deactivated. Contact an administrator.",
      ),
    });

    renderLogin();
    await waitForLoginForm();
    await fillAndSubmit("alice", "StrongPass123!");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account has been deactivated. Contact an administrator.",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
  });

  it("maps server-side validation errors to the matching form fields", async () => {
    mockApi({
      "GET auth/me/": unauthenticatedResponse(),
      "GET auth/csrf/": jsonResponse({ csrfToken: "csrf-token" }),
      "POST auth/login/": apiErrorResponse(
        400,
        "validation_error",
        "Request validation failed.",
        {
          identifier: ["This field may not be blank."],
          password: ["This password is too common."],
        },
      ),
    });

    renderLogin();
    await waitForLoginForm();
    await fillAndSubmit("alice", "password");

    expect(await screen.findByText("This field may not be blank.")).toBeInTheDocument();
    expect(screen.getByText("This password is too common.")).toBeInTheDocument();
    expect(screen.getByLabelText("Username or email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
  });

  it("still allows login when the initial session check fails", async () => {
    const user = sessionUser({ role: "manager", username: "mary" });
    let meAttempts = 0;
    const fetchMock = vi.fn(async (url, init = {}) => {
      const target = String(url);
      if (target === `${BASE_URL}/auth/me/`) {
        meAttempts += 1;
        if (meAttempts === 1) {
          throw new TypeError("Failed to fetch");
        }
        return jsonResponse({ user });
      }
      if (target === `${BASE_URL}/auth/csrf/`) {
        return jsonResponse({ csrfToken: "retry-csrf" });
      }
      if (target === `${BASE_URL}/auth/login/`) {
        expect(init.method).toBe("POST");
        return jsonResponse({ message: "Login successful.", user });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderLogin();
    await waitForLoginForm();

    expect(screen.getByRole("alert")).toHaveTextContent(
      /We could not verify an existing session/i,
    );

    await fillAndSubmit("mary", "StrongPass123!");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Manager Dashboard" }),
    ).toBeInTheDocument();
  });

  it("redirects an already authenticated user straight to their dashboard", async () => {
    const fetchMock = mockApi({
      "GET auth/me/": jsonResponse({ user: sessionUser({ role: "administrator" }) }),
    });

    renderLogin();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Administrator Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1, name: "Log in" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
