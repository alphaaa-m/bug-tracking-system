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
  assignees: [],
  statuses: [{ value: "new", label: "New" }],
  severities: [
    { value: "critical", label: "Critical" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
  ],
  priorities: [
    { value: "urgent", label: "Urgent" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
  ],
  source_types: [{ value: "manual", label: "Manual" }],
  attachment_limits: {
    allowed_extensions: ["png", "jpg", "jpeg", "pdf", "txt"],
    max_size_bytes: 5 * 1024 * 1024,
    max_files_per_bug: 10,
  },
};

const CREATED_BUG = {
  id: 7,
  bug_id: "BUG-000007",
  title: "Login fails on empty password",
  description: "Submitting an empty password crashes the login form.",
  steps_to_reproduce: "1. Open login page.\n2. Submit an empty password.",
  expected_result: "A validation message is shown.",
  actual_result: "The page crashes.",
  environment: "Chrome 120 on Windows 11",
  severity: "high",
  severity_display: "High",
  priority: "urgent",
  priority_display: "Urgent",
  status: "new",
  status_display: "New",
  source_type: "manual",
  source_type_display: "Manual",
  project: 1,
  project_name: "Orbit Platform",
  project_key: "ORBIT",
  module: 11,
  module_name: "Auth",
  reporter: 2,
  reporter_username: "tess",
  assignee: null,
  assignee_username: null,
  attachments_count: 0,
  permissions: { can_edit: true, can_upload_attachments: true },
  created_at: "2026-02-10T09:30:00Z",
  updated_at: "2026-02-10T09:30:00Z",
};

const ATTACHMENT = {
  id: 21,
  bug: 7,
  original_filename: "screenshot.png",
  content_type: "image/png",
  file_size: 2048,
  uploaded_by: 2,
  uploaded_by_username: "tess",
  download_url: "/api/v1/bugs/7/attachments/21/download/",
  created_at: "2026-02-10T09:31:00Z",
};

const SUBMITTED_PAYLOAD = {
  project: 1,
  module: 11,
  title: "Login fails on empty password",
  description: "Submitting an empty password crashes the login form.",
  steps_to_reproduce: "1. Open login page.\n2. Submit an empty password.",
  expected_result: "A validation message is shown.",
  actual_result: "The page crashes.",
  severity: "high",
  priority: "urgent",
  environment: "Chrome 120 on Windows 11",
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

function formRoutes(overrides = {}) {
  return {
    "GET auth/me/": jsonResponse({ user: TESTER }),
    "GET bugs/filter-options/": jsonResponse(OPTIONS),
    ...overrides,
  };
}

function detailsRoutes(overrides = {}) {
  return {
    "GET bugs/7/": jsonResponse({ bug: CREATED_BUG }),
    "GET bugs/7/attachments/": jsonResponse({ count: 0, results: [] }),
    "GET bugs/filter-options/": jsonResponse(OPTIONS),
    ...overrides,
  };
}

async function openForm(overrides = {}) {
  const fetchMock = mockApi(formRoutes(overrides));
  renderApp("/bugs/new");
  await screen.findByRole("heading", { level: 1, name: "Report a bug" });
  await screen.findByLabelText("Title");
  return fetchMock;
}

async function fillRequiredFields(user) {
  await user.selectOptions(screen.getByLabelText("Project"), "1");
  await user.selectOptions(screen.getByLabelText("Module"), "11");
  await user.type(screen.getByLabelText("Title"), SUBMITTED_PAYLOAD.title);
  await user.type(screen.getByLabelText("Description"), SUBMITTED_PAYLOAD.description);
  await user.type(
    screen.getByLabelText("Steps to reproduce"),
    "1. Open login page.{enter}2. Submit an empty password.",
  );
  await user.type(
    screen.getByLabelText("Expected result"),
    SUBMITTED_PAYLOAD.expected_result,
  );
  await user.type(
    screen.getByLabelText("Actual result"),
    SUBMITTED_PAYLOAD.actual_result,
  );
  await user.selectOptions(screen.getByLabelText("Severity"), "high");
  await user.selectOptions(screen.getByLabelText("Priority"), "urgent");
  await user.type(screen.getByLabelText("Environment"), SUBMITTED_PAYLOAD.environment);
}

describe("Bug report form page", () => {
  it("shows a loading state before form options resolve", async () => {
    let resolveOptions;
    mockApi(
      formRoutes({
        "GET bugs/filter-options/": () =>
          new Promise((resolve) => {
            resolveOptions = resolve;
          }),
      }),
    );

    renderApp("/bugs/new");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Report a bug" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Loading form options…")).toBeInTheDocument();
    await waitFor(() => expect(resolveOptions).toBeTypeOf("function"));
    await act(async () => {
      resolveOptions(jsonResponse(OPTIONS));
    });
    expect(await screen.findByLabelText("Title")).toBeInTheDocument();
  });

  it("renders the form with allowed attachment hints and module filtering", async () => {
    await openForm();
    const user = userEvent.setup();

    expect(
      screen.getByText(/Allowed types:.*\.PNG, \.JPG, \.JPEG, \.PDF, \.TXT/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Module")).toBeDisabled();

    await user.selectOptions(screen.getByLabelText("Project"), "1");
    const moduleSelect = screen.getByLabelText("Module");
    expect(within(moduleSelect).getByRole("option", { name: "Auth" })).toBeInTheDocument();
    expect(
      within(moduleSelect).getByRole("option", { name: "Billing" }),
    ).toBeInTheDocument();
    expect(
      within(moduleSelect).queryByRole("option", { name: "Scanner" }),
    ).not.toBeInTheDocument();

    await user.selectOptions(moduleSelect, "11");
    await user.selectOptions(screen.getByLabelText("Project"), "2");
    expect(moduleSelect).toHaveValue("");
    expect(
      within(moduleSelect).getByRole("option", { name: "Scanner" }),
    ).toBeInTheDocument();
    expect(
      within(moduleSelect).queryByRole("option", { name: "Auth" }),
    ).not.toBeInTheDocument();
  });

  it("validates required fields and attachment constraints on the client", async () => {
    await openForm({
      "GET bugs/filter-options/": jsonResponse({
        ...OPTIONS,
        attachment_limits: {
          allowed_extensions: ["txt"],
          max_size_bytes: 10,
          max_files_per_bug: 1,
        },
      }),
    });
    const user = userEvent.setup({ applyAccept: false });

    await user.click(screen.getByRole("button", { name: "Submit bug report" }));

    expect(screen.getByText("Project is required.")).toBeInTheDocument();
    expect(screen.getByText("Module is required.")).toBeInTheDocument();
    expect(screen.getAllByText("Title is required.").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Steps to reproduce is required.").length,
    ).toBeGreaterThan(0);

    await fillRequiredFields(user);

    const exe = new File(["MZ"], "payload.exe", { type: "application/octet-stream" });
    await user.upload(screen.getByLabelText("Attachments (optional)"), exe);
    await user.click(screen.getByRole("button", { name: "Submit bug report" }));
    expect(
      screen.getByText(/Unsupported file type\. Allowed types: \.txt\./),
    ).toBeInTheDocument();

    const large = new File(["0123456789abcdef"], "large.txt", { type: "text/plain" });
    const second = new File(["ok"], "second.txt", { type: "text/plain" });
    await user.upload(screen.getByLabelText("Attachments (optional)"), [large, second]);
    await user.click(screen.getByRole("button", { name: "Submit bug report" }));
    expect(
      screen.getByText(/A bug can have at most 1 attachments\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/File exceeds the maximum allowed size of 10 B\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText("large.txt (16 B)"),
    ).toBeInTheDocument();
  });

  it("submits a bug report and uploads attachments as multipart data", async () => {
    const fetchMock = mockApi(
      formRoutes({
        "POST bugs/": jsonResponse(
          { message: "Bug created successfully.", bug: CREATED_BUG },
          201,
        ),
        "POST bugs/7/attachments/": jsonResponse(
          { message: "Attachments uploaded successfully.", attachments: [ATTACHMENT] },
          201,
        ),
        ...detailsRoutes(),
      }),
    );
    const user = userEvent.setup();
    document.cookie = "csrftoken=bug-create-token";

    renderApp("/bugs/new");
    await screen.findByLabelText("Title");
    await fillRequiredFields(user);
    const file = new File(["png-bytes"], "screenshot.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Attachments (optional)"), file);
    expect(screen.getByText("screenshot.png (9 B)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Submit bug report" }));

    expect(
      await screen.findByText("Bug BUG-000007 reported with 1 attachment."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: CREATED_BUG.title }),
    ).toBeInTheDocument();

    const createCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/bugs/` && init.method === "POST",
    );
    expect(createCall).toBeTruthy();
    expect(JSON.parse(createCall[1].body)).toEqual(SUBMITTED_PAYLOAD);
    expect(createCall[1].headers["X-CSRFToken"]).toBe("bug-create-token");

    const uploadCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/bugs/7/attachments/` && init.method === "POST",
    );
    expect(uploadCall).toBeTruthy();
    expect(uploadCall[1].body).toBeInstanceOf(FormData);
    expect(uploadCall[1].headers["Content-Type"]).toBeUndefined();
    expect(uploadCall[1].body.getAll("files")[0].name).toBe("screenshot.png");
  });

  it("keeps the created bug and warns if attachment upload fails", async () => {
    mockApi(
      formRoutes({
        "POST bugs/": jsonResponse(
          { message: "Bug created successfully.", bug: CREATED_BUG },
          201,
        ),
        "POST bugs/7/attachments/": apiErrorResponse(
          400,
          "validation_error",
          "Request validation failed.",
          { files: ["File type is not allowed."] },
        ),
        ...detailsRoutes(),
      }),
    );
    const user = userEvent.setup();

    renderApp("/bugs/new");
    await screen.findByLabelText("Title");
    await fillRequiredFields(user);
    const file = new File(["png-bytes"], "screenshot.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Attachments (optional)"), file);
    await user.click(screen.getByRole("button", { name: "Submit bug report" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Bug BUG-000007 was reported, but attachments could not be uploaded: File type is not allowed.",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: CREATED_BUG.title }),
    ).toBeInTheDocument();
  });

  it("shows validation errors returned by the backend without losing input", async () => {
    mockApi(
      formRoutes({
        "POST bugs/": apiErrorResponse(
          400,
          "validation_error",
          "Request validation failed.",
          {
            module: ["Selected module does not belong to the selected project."],
            title: ["Title is too short."],
          },
        ),
      }),
    );
    const user = userEvent.setup();

    renderApp("/bugs/new");
    await screen.findByLabelText("Title");
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Submit bug report" }));

    expect(
      await screen.findByText(
        "Selected module does not belong to the selected project.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Title is too short.")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue(SUBMITTED_PAYLOAD.title);
  });

  it("checks duplicates, lists advisory suggestions, and still allows submission", async () => {
    const suggestion = {
      id: 3,
      bug_id: "BUG-000003",
      title: "Empty password crashes login",
      status: "new",
      status_display: "New",
      severity: "high",
      severity_display: "High",
      priority: "urgent",
      priority_display: "Urgent",
      similarity_score: 0.82,
    };
    const fetchMock = mockApi(
      formRoutes({
        "POST bugs/check-duplicates/": jsonResponse({
          count: 1,
          suggestions: [suggestion],
          results: [suggestion],
          advisory: true,
          message: "Advisory only.",
        }),
        "POST bugs/": jsonResponse(
          { message: "Bug created successfully.", bug: CREATED_BUG },
          201,
        ),
        ...detailsRoutes(),
      }),
    );
    const user = userEvent.setup();

    renderApp("/bugs/new");
    await screen.findByLabelText("Title");
    await fillRequiredFields(user);

    await user.click(screen.getByRole("button", { name: "Check for duplicates" }));

    expect(
      await screen.findByText(/Possible duplicates found \(1\)/),
    ).toBeInTheDocument();
    expect(screen.getByText("82% similar")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "BUG-000003" })).toHaveAttribute(
      "href",
      "/bugs/3",
    );
    expect(
      screen.getByRole("link", { name: "Empty password crashes login" }),
    ).toHaveAttribute("href", "/bugs/3");
    expect(screen.getByText(/do not block your submission/i)).toBeInTheDocument();

    const dupCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/bugs/check-duplicates/` && init.method === "POST",
    );
    expect(JSON.parse(dupCall[1].body)).toEqual({
      project: 1,
      module: 11,
      title: SUBMITTED_PAYLOAD.title,
      description: SUBMITTED_PAYLOAD.description,
      steps_to_reproduce: SUBMITTED_PAYLOAD.steps_to_reproduce,
    });

    await user.click(screen.getByRole("button", { name: "Submit bug report" }));

    expect(
      await screen.findByText("Bug BUG-000007 reported."),
    ).toBeInTheDocument();
  });

  it("shows a clear message when duplicates are checked without project or title", async () => {
    const fetchMock = await openForm();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Check for duplicates" }));
    expect(
      await screen.findByText(
        "Select a project and enter a title before checking for duplicates.",
      ),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) =>
        url.includes("check-duplicates"),
      ),
    ).toBe(false);
  });

  it("shows no-duplicate success and reports duplicate-check failures", async () => {
    let calls = 0;
    mockApi(
      formRoutes({
        "POST bugs/check-duplicates/": () => {
          calls += 1;
          if (calls === 1) {
            return apiErrorResponse(
              500,
              "server_error",
              "Duplicate check unavailable.",
            );
          }
          return jsonResponse({ count: 0, suggestions: [], advisory: true });
        },
      }),
    );
    const user = userEvent.setup();

    renderApp("/bugs/new");
    await screen.findByLabelText("Title");
    await user.selectOptions(screen.getByLabelText("Project"), "1");
    await user.type(screen.getByLabelText("Title"), "Some bug");

    await user.click(screen.getByRole("button", { name: "Check for duplicates" }));
    expect(
      await screen.findByText("Duplicate check unavailable."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Check for duplicates" }));
    expect(
      await screen.findByText("No possible duplicate bugs were found."),
    ).toBeInTheDocument();
  });

  it("shows an options error with retry", async () => {
    let attempts = 0;
    mockApi(
      formRoutes({
        "GET bugs/filter-options/": () => {
          attempts += 1;
          if (attempts === 1) {
            return apiErrorResponse(500, "server_error", "Options failed.");
          }
          return jsonResponse(OPTIONS);
        },
      }),
    );
    renderApp("/bugs/new");

    expect(await screen.findByText("Options failed.")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByLabelText("Title")).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("blocks managers from the report bug route", async () => {
    const fetchMock = mockApi(
      formRoutes({
        "GET auth/me/": jsonResponse({ user: MANAGER }),
      }),
    );
    renderApp("/bugs/new");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Access denied" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 1, name: "Report a bug" }),
    ).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) =>
        url.includes("bugs/filter-options"),
      ),
    ).toBe(false);
  });
});
