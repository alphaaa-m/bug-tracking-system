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

const BUG = {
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
  attachments_count: 1,
  permissions: { can_edit: true, can_upload_attachments: true },
  created_at: "2026-02-10T09:30:00Z",
  updated_at: "2026-02-10T10:15:00Z",
};

function stubObjectUrls(createUrl = "blob:mock-url") {
  class MockURL extends URL {}
  MockURL.createObjectURL = vi.fn(() => createUrl);
  MockURL.revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", MockURL);
  return MockURL;
}

const ATTACHMENT = {
  id: 21,
  bug: 7,
  original_filename: "screen.png",
  content_type: "image/png",
  file_size: 2048,
  uploaded_by: 2,
  uploaded_by_username: "tess",
  download_url: "/api/v1/bugs/7/attachments/21/download/",
  created_at: "2026-02-10T09:31:00Z",
};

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
    <MemoryRouter initialEntries={initialEntries || [initialPath]}>
      <App />
    </MemoryRouter>,
  );
}

function detailRoutes(overrides = {}) {
  return {
    "GET auth/me/": jsonResponse({ user: TESTER }),
    "GET bugs/7/": jsonResponse({ bug: BUG }),
    "GET bugs/7/attachments/": jsonResponse({
      count: 1,
      results: [ATTACHMENT],
    }),
    "GET bugs/filter-options/": jsonResponse(OPTIONS),
    ...overrides,
  };
}

async function openDetails(overrides = {}, initialEntries) {
  const fetchMock = mockApi(detailRoutes(overrides));
  renderApp("/bugs/7", initialEntries);
  await screen.findByRole("heading", { level: 1, name: BUG.title });
  await screen.findByText("screen.png");
  return fetchMock;
}

function downloadResponse(filename = "screen.png", blob = new Blob(["img"], { type: "image/png" }), contentType = "image/png") {
  return {
    ok: true,
    status: 200,
    headers: {
      get: (name) => {
        const lower = name.toLowerCase();
        if (lower === "content-type") return contentType;
        if (lower === "content-disposition") {
          return `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
        }
        return null;
      },
    },
    blob: async () => blob,
  };
}

describe("Bug details page", () => {
  it("shows a loading state before the bug details resolve", async () => {
    let resolveBug;
    mockApi(
      detailRoutes({
        "GET bugs/7/": () =>
          new Promise((resolve) => {
            resolveBug = resolve;
          }),
      }),
    );

    renderApp("/bugs/7");

    expect(
      await screen.findByText("Loading bug…"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1, name: BUG.title })).not.toBeInTheDocument();

    await waitFor(() => expect(resolveBug).toBeTypeOf("function"));
    await act(async () => {
      resolveBug(jsonResponse({ bug: BUG }));
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: BUG.title }),
    ).toBeInTheDocument();
  });

  it("displays bug overview, details, timestamps, and attachments", async () => {
    await openDetails();

    expect(screen.getByText("Bug BUG-000007")).toBeInTheDocument();
    expect(screen.getAllByText("High").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Urgent").length).toBeGreaterThan(0);
    expect(screen.getAllByText("New").length).toBeGreaterThan(0);

    const overview = screen.getByRole("region", { name: "Bug overview" });
    expect(within(overview).getByText("BUG-000007")).toBeInTheDocument();
    expect(within(overview).getByText("ORBIT")).toBeInTheDocument();
    expect(within(overview).getByText("Orbit Platform")).toBeInTheDocument();
    expect(within(overview).getByText("Auth")).toBeInTheDocument();
    expect(within(overview).getByText("Manual")).toBeInTheDocument();
    expect(within(overview).getByText("tess")).toBeInTheDocument();
    expect(within(overview).getByText("Unassigned")).toBeInTheDocument();
    expect(within(overview).getByText("Feb 10, 2026, 09:30 UTC")).toBeInTheDocument();
    expect(within(overview).getByText("Feb 10, 2026, 10:15 UTC")).toBeInTheDocument();

    const detailPanel = screen.getByRole("region", { name: "Bug details" });
    expect(
      within(detailPanel).getByText(BUG.description),
    ).toBeInTheDocument();
    expect(within(detailPanel).getByText(/Submit an empty password/)).toBeInTheDocument();
    expect(within(detailPanel).getByText("A validation message is shown.")).toBeInTheDocument();
    expect(within(detailPanel).getByText("The page crashes.")).toBeInTheDocument();
    expect(within(detailPanel).getByText("Chrome 120 on Windows 11")).toBeInTheDocument();

    const attachmentsPanel = screen.getByRole("region", { name: "Attachments" });
    expect(within(attachmentsPanel).getByText("1 total")).toBeInTheDocument();
    expect(within(attachmentsPanel).getByText("screen.png")).toBeInTheDocument();
    expect(
      within(attachmentsPanel).getByText(/image\/png.*2 KB.*Uploaded by tess/),
    ).toBeInTheDocument();
    expect(
      within(attachmentsPanel).getByRole("button", { name: "Download screen.png" }),
    ).toBeInTheDocument();
    expect(
      within(attachmentsPanel).getByRole("button", { name: "Preview screen.png" }),
    ).toBeInTheDocument();
  });

  it("hides edit and upload controls when the backend permissions deny them", async () => {
    await openDetails({
      "GET bugs/7/": jsonResponse({
        bug: {
          ...BUG,
          permissions: { can_edit: false, can_upload_attachments: false },
        },
      }),
    });

    expect(screen.queryByRole("button", { name: "Edit bug" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: "Upload attachments" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download screen.png" }),
    ).toBeInTheDocument();
  });

  it("shows an unavailable state with retry when loading fails", async () => {
    let attempts = 0;
    mockApi(
      detailRoutes({
        "GET bugs/7/": () => {
          attempts += 1;
          if (attempts === 1) {
            return apiErrorResponse(404, "not_found", "Bug not found.");
          }
          return jsonResponse({ bug: BUG });
        },
      }),
    );
    renderApp("/bugs/7");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Bug unavailable" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Bug not found.");
    expect(screen.queryByText(BUG.description)).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: BUG.title }),
    ).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("shows flash messages passed via navigation state", async () => {
    mockApi(detailRoutes());
    renderApp("/bugs/7", [
      {
        pathname: "/bugs/7",
        state: { flash: "Bug BUG-000007 reported.", flashType: "success" },
      },
    ]);

    expect(
      await screen.findByText("Bug BUG-000007 reported."),
    ).toBeInTheDocument();
  });

  it("edits permitted fields through an inline form and keeps protected fields read-only", async () => {
    const updatedBug = {
      ...BUG,
      title: "Login fails when password is empty",
      severity: "critical",
      severity_display: "Critical",
      updated_at: "2026-02-11T12:00:00Z",
    };
    const fetchMock = await openDetails({
      "PATCH bugs/7/": jsonResponse(
        { message: "Bug updated successfully.", bug: updatedBug },
        200,
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Edit bug" }));
    const form = screen.getByRole("region", { name: "Edit bug" });
    expect(within(form).getByLabelText("Title")).toHaveValue(BUG.title);
    expect(within(form).getByLabelText("Description")).toHaveValue(BUG.description);

    expect(within(form).queryByLabelText("Project")).not.toBeInTheDocument();
    expect(within(form).queryByLabelText("Reporter")).not.toBeInTheDocument();
    expect(within(form).queryByLabelText("Status")).not.toBeInTheDocument();
    expect(within(form).queryByLabelText("Assignee")).not.toBeInTheDocument();
    expect(within(form).queryByLabelText("Bug ID")).not.toBeInTheDocument();

    const moduleSelect = within(form).getByLabelText("Module");
    expect(within(moduleSelect).getByRole("option", { name: "Auth" })).toBeInTheDocument();
    expect(
      within(moduleSelect).getByRole("option", { name: "Billing" }),
    ).toBeInTheDocument();
    expect(
      within(moduleSelect).queryByRole("option", { name: "Scanner" }),
    ).not.toBeInTheDocument();

    const titleInput = within(form).getByLabelText("Title");
    await user.clear(titleInput);
    await user.type(titleInput, updatedBug.title);
    await user.selectOptions(within(form).getByLabelText("Severity"), "critical");
    document.cookie = "csrftoken=bug-edit-token";
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Bug BUG-000007 updated."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: updatedBug.title }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Edit bug" }),
    ).not.toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/bugs/7/` && init.method === "PATCH",
    );
    expect(patchCall).toBeTruthy();
    expect(patchCall[1].headers["X-CSRFToken"]).toBe("bug-edit-token");
    expect(JSON.parse(patchCall[1].body)).toEqual({
      module: 11,
      title: updatedBug.title,
      description: BUG.description,
      steps_to_reproduce: BUG.steps_to_reproduce,
      expected_result: BUG.expected_result,
      actual_result: BUG.actual_result,
      severity: "critical",
      priority: BUG.priority,
      environment: BUG.environment,
    });
    expect(JSON.parse(patchCall[1].body)).not.toHaveProperty("project");
    expect(JSON.parse(patchCall[1].body)).not.toHaveProperty("reporter");
    expect(JSON.parse(patchCall[1].body)).not.toHaveProperty("status");
  });

  it("validates edit fields on the client and maps backend errors", async () => {
    const fetchMock = await openDetails({
      "PATCH bugs/7/": apiErrorResponse(
        400,
        "validation_error",
        "Request validation failed.",
        { module: ["Selected module does not belong to the selected project."] },
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Edit bug" }));
    let form = screen.getByRole("region", { name: "Edit bug" });

    await user.clear(within(form).getByLabelText("Title"));
    await user.click(within(form).getByRole("button", { name: "Save changes" }));
    expect(
      within(form).getAllByText("Title is required.").length,
    ).toBeGreaterThan(0);
    expect(
      fetchMock.mock.calls.some(([, init]) => init.method === "PATCH"),
    ).toBe(false);

    await user.type(within(form).getByLabelText("Title"), BUG.title);
    await user.click(within(form).getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText(
        "Selected module does not belong to the selected project.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Edit bug" })).toBeInTheDocument();

    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("region", { name: "Edit bug" }),
    ).not.toBeInTheDocument();
  });

  it("uploads attachments, updates the list, and validates files on the client", async () => {
    const newAttachment = {
      ...ATTACHMENT,
      id: 22,
      original_filename: "notes.txt",
      content_type: "text/plain",
      file_size: 5,
    };
    const fetchMock = await openDetails({
      "GET bugs/filter-options/": jsonResponse({
        ...OPTIONS,
        attachment_limits: {
          allowed_extensions: ["txt"],
          max_size_bytes: 10,
          max_files_per_bug: 2,
        },
      }),
      "POST bugs/7/attachments/": jsonResponse(
        { message: "Attachments uploaded successfully.", attachments: [newAttachment] },
        201,
      ),
    });
    const user = userEvent.setup({ applyAccept: false });
    const form = screen.getByRole("form", { name: "Upload attachments" });

    const exe = new File(["MZ"], "payload.exe", { type: "application/octet-stream" });
    await user.upload(within(form).getByLabelText("Attach files"), exe);
    await user.click(within(form).getByRole("button", { name: "Upload attachments" }));
    expect(
      await within(screen.getByRole("region", { name: "Attachments" })).findByText(
        /Unsupported file type\. Allowed types: \.txt\./,
      ),
    ).toBeInTheDocument();

    const big = new File(["0123456789abcdef"], "big.txt", { type: "text/plain" });
    await user.upload(within(form).getByLabelText("Attach files"), big);
    await user.click(within(form).getByRole("button", { name: "Upload attachments" }));
    expect(
      await within(screen.getByRole("region", { name: "Attachments" })).findByText(
        /File exceeds the maximum allowed size of 10 B\./,
      ),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          url === `${BASE_URL}/bugs/7/attachments/` && init.method === "POST",
      ),
    ).toBe(false);

    const notes = new File(["hello"], "notes.txt", { type: "text/plain" });
    await user.upload(within(form).getByLabelText("Attach files"), notes);
    document.cookie = "csrftoken=attachment-token";
    await user.click(within(form).getByRole("button", { name: "Upload attachments" }));

    expect(await screen.findByText("1 attachment uploaded.")).toBeInTheDocument();
    expect(screen.getByText("notes.txt")).toBeInTheDocument();
    expect(screen.getByText("2 total")).toBeInTheDocument();

    const uploadCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${BASE_URL}/bugs/7/attachments/` && init.method === "POST",
    );
    expect(uploadCall[1].headers["X-CSRFToken"]).toBe("attachment-token");
    expect(uploadCall[1].body).toBeInstanceOf(FormData);
    expect(uploadCall[1].body.getAll("files")[0].name).toBe("notes.txt");
  });

  it("shows server upload errors in the attachments panel", async () => {
    await openDetails({
      "POST bugs/7/attachments/": apiErrorResponse(
        403,
        "permission_denied",
        "You do not have permission to upload attachments to this bug.",
      ),
    });
    const user = userEvent.setup();
    const form = screen.getByRole("form", { name: "Upload attachments" });
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    await user.upload(within(form).getByLabelText("Attach files"), file);
    await user.click(within(form).getByRole("button", { name: "Upload attachments" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You do not have permission to upload attachments to this bug.",
    );
    expect(screen.getByText("1 total")).toBeInTheDocument();
  });

  it("downloads attachments through the authenticated endpoint", async () => {
    stubObjectUrls("blob:mock-url");
    const clicked = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function captureClick() {
        clicked.push({ download: this.download, href: this.href });
      });
    const blob = new Blob(["hello"], { type: "text/plain" });
    await openDetails({
      "GET bugs/7/attachments/21/download/": downloadResponse(
        "report.txt",
        blob,
        "text/plain",
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Download screen.png" }));

    expect(await screen.findByText("Downloaded report.txt.")).toBeInTheDocument();
    expect(clicked).toEqual([{ download: "report.txt", href: "blob:mock-url" }]);
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    clickSpy.mockRestore();
  });

  it("reports download failures without crashing", async () => {
    await openDetails({
      "GET bugs/7/attachments/21/download/": apiErrorResponse(
        404,
        "not_found",
        "Attachment file is unavailable.",
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Download screen.png" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Attachment file is unavailable.",
    );
  });

  it("previews and hides image attachments using object URLs", async () => {
    stubObjectUrls("blob:preview-url");
    const fetchMock = await openDetails({
      "GET bugs/7/attachments/21/download/": downloadResponse(
        "screen.png",
        new Blob(["img"], { type: "image/png" }),
        "image/png",
      ),
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Preview screen.png" }));

    const image = await screen.findByRole("img", {
      name: "Preview of screen.png",
    });
    expect(image).toHaveAttribute("src", "blob:preview-url");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(
      fetchMock.mock.calls.some(
        ([url]) => url === `${BASE_URL}/bugs/7/attachments/21/download/`,
      ),
    ).toBe(true);

    await user.click(screen.getByRole("button", { name: "Hide preview screen.png" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("img", { name: "Preview of screen.png" }),
      ).not.toBeInTheDocument();
    });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-url");
  });
});
