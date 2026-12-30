import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseFilenameFromDisposition } from "./client.js";
import {
  checkDuplicateBugs,
  createBug,
  downloadBugAttachment,
  getBug,
  getBugFilterOptions,
  listBugAttachments,
  listBugs,
  updateBug,
  uploadBugAttachments,
} from "./bugs.js";
import {
  BASE_URL,
  apiErrorResponse,
  jsonResponse,
  mockApi,
} from "../test/apiMocks.js";

const FILTER_OPTIONS = {
  projects: [{ id: 1, name: "Orbit", project_key: "ORBIT" }],
  modules: [{ id: 2, project: 1, name: "Auth" }],
  assignees: [{ id: 3, username: "dev" }],
  statuses: [{ value: "new", label: "New" }],
  severities: [{ value: "high", label: "High" }],
  priorities: [{ value: "urgent", label: "Urgent" }],
  source_types: [{ value: "manual", label: "Manual" }],
  attachment_limits: {
    allowed_extensions: ["png", "pdf"],
    max_size_bytes: 1024,
    max_files_per_bug: 3,
  },
};

const BUG = {
  id: 7,
  bug_id: "BUG-000007",
  title: "Login fails",
  project: 1,
  module: 2,
  severity: "high",
  priority: "urgent",
  status: "new",
};

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

describe("bugs API wrappers", () => {
  it("lists bugs with a query string that omits empty filters and normalizes meta", async () => {
    const fetchMock = mockApi({
      "GET bugs/": jsonResponse({
        count: 1,
        page: 2,
        page_size: 10,
        total_pages: 3,
        next: 3,
        previous: 1,
        results: [BUG],
      }),
    });

    const result = await listBugs({
      search: "login",
      status: "new",
      project: "",
      module: null,
      page: 2,
      page_size: 10,
    });

    expect(result).toEqual({
      count: 1,
      page: 2,
      pageSize: 10,
      totalPages: 3,
      next: 3,
      previous: 1,
      results: [BUG],
    });
    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE_URL}/bugs/?search=login&status=new&page=2&page_size=10`,
    );
  });

  it("fills safe defaults when list responses omit pagination fields", async () => {
    mockApi({ "GET bugs/": jsonResponse({ results: [] }) });
    const result = await listBugs();
    expect(result).toEqual({
      count: 0,
      page: 1,
      pageSize: 20,
      totalPages: 0,
      next: null,
      previous: null,
      results: [],
    });
  });

  it("unwraps bug responses for get, create, and update", async () => {
    const fetchMock = mockApi({
      "GET bugs/7/": jsonResponse({ bug: BUG }),
      "POST bugs/": jsonResponse({ bug: BUG }, 201),
      "PATCH bugs/7/": jsonResponse({ bug: { ...BUG, title: "Updated" } }),
    });

    expect(await getBug(7)).toEqual(BUG);
    expect(await createBug({ title: "Login fails" })).toEqual(BUG);
    expect(await updateBug(7, { title: "Updated" })).toEqual({
      ...BUG,
      title: "Updated",
    });

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => init.method === "PATCH",
    );
    expect(JSON.parse(patchCall[1].body)).toEqual({ title: "Updated" });
  });

  it("accepts bare bug payloads without a bug envelope", async () => {
    mockApi({
      "GET bugs/7/": jsonResponse(BUG),
      "POST bugs/": jsonResponse(BUG, 201),
      "PATCH bugs/7/": jsonResponse(BUG),
    });

    expect(await getBug(7)).toEqual(BUG);
    expect(await createBug({})).toEqual(BUG);
    expect(await updateBug(7, {})).toEqual(BUG);
  });

  it("normalizes duplicate suggestions from either suggestions or results", async () => {
    const suggestion = { id: 3, bug_id: "BUG-000003", similarity_score: 0.8 };
    mockApi({
      "POST bugs/check-duplicates/": jsonResponse({
        count: 1,
        results: [suggestion],
        advisory: true,
        message: "Advisory only.",
      }),
    });

    const result = await checkDuplicateBugs({ title: "Login fails" });
    expect(result).toEqual({
      count: 1,
      suggestions: [suggestion],
      advisory: true,
      message: "Advisory only.",
    });
  });

  it("maps filter options and attachment limits with defaults", async () => {
    mockApi({
      "GET bugs/filter-options/": jsonResponse(FILTER_OPTIONS),
    });

    const options = await getBugFilterOptions();
    expect(options.projects).toEqual(FILTER_OPTIONS.projects);
    expect(options.attachmentLimits).toEqual({
      allowedExtensions: ["png", "pdf"],
      maxSizeBytes: 1024,
      maxFilesPerBug: 3,
    });
  });

  it("falls back to default attachment limits when the API omits them", async () => {
    mockApi({
      "GET bugs/filter-options/": jsonResponse({ projects: [] }),
    });

    const options = await getBugFilterOptions();
    expect(options.attachmentLimits).toEqual({
      allowedExtensions: ["png", "jpg", "jpeg", "pdf", "txt"],
      maxSizeBytes: 5 * 1024 * 1024,
      maxFilesPerBug: 10,
    });
  });

  it("lists attachments and tolerates a missing results key", async () => {
    const attachment = {
      id: 1,
      original_filename: "log.txt",
      content_type: "text/plain",
      file_size: 12,
    };
    mockApi({
      "GET bugs/7/attachments/": jsonResponse({
        count: 1,
        results: [attachment],
      }),
    });
    expect(await listBugAttachments(7)).toEqual([attachment]);

    mockApi({ "GET bugs/7/attachments/": jsonResponse({}) });
    expect(await listBugAttachments(7)).toEqual([]);
  });

  it("uploads attachments as multipart FormData without JSON content type", async () => {
    const fetchMock = mockApi({
      "POST bugs/7/attachments/": jsonResponse(
        { attachments: [{ id: 1, original_filename: "screenshot.png" }] },
        201,
      ),
    });
    const file = new File(["hello"], "screenshot.png", { type: "image/png" });

    const created = await uploadBugAttachments(7, [file]);

    expect(created).toEqual([{ id: 1, original_filename: "screenshot.png" }]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/bugs/7/attachments/`);
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.headers["Content-Type"]).toBeUndefined();
    expect(init.headers["X-CSRFToken"]).toBeUndefined();
    const uploaded = init.body.getAll("files");
    expect(uploaded).toHaveLength(1);
    expect(uploaded[0].name).toBe("screenshot.png");
  });

  it("downloads an attachment as a blob and parses the filename header", async () => {
    const blob = new Blob(["hello"], { type: "text/plain" });
    mockApi({
      "GET bugs/7/attachments/9/download/": {
        ok: true,
        status: 200,
        headers: {
          get: (name) => {
            const lower = name.toLowerCase();
            if (lower === "content-type") return "text/plain";
            if (lower === "content-disposition") {
              return 'attachment; filename="fallback.txt"; filename*=UTF-8\'\'safe%20name.txt';
            }
            return null;
          },
        },
        blob: async () => blob,
      },
    });

    const result = await downloadBugAttachment(7, 9, "fallback.txt");
    expect(result.blob).toBe(blob);
    expect(result.filename).toBe("safe name.txt");
    expect(result.contentType).toBe("text/plain");
  });

  it("surfaces JSON errors from attachment downloads", async () => {
    mockApi({
      "GET bugs/7/attachments/9/download/": apiErrorResponse(
        404,
        "not_found",
        "Attachment not found.",
      ),
    });

    await expect(downloadBugAttachment(7, 9, "missing.txt")).rejects.toMatchObject({
      status: 404,
      code: "not_found",
      message: "Attachment not found.",
    });
  });
});

describe("parseFilenameFromDisposition", () => {
  it("prefers RFC 5987 filename* and strips directory components", () => {
    expect(
      parseFilenameFromDisposition(
        "attachment; filename=\"plain.txt\"; filename*=UTF-8''..%2F..%2Fevil.txt",
        "fallback.txt",
      ),
    ).toBe("evil.txt");
  });

  it("handles quoted, unquoted, and malformed headers safely", () => {
    expect(parseFilenameFromDisposition('attachment; filename="report.pdf"', "x")).toBe(
      "report.pdf",
    );
    expect(parseFilenameFromDisposition("attachment; filename=notes.txt", "x")).toBe(
      "notes.txt",
    );
    expect(parseFilenameFromDisposition("attachment; filename=\"a/b/c.txt\"", "x")).toBe(
      "c.txt",
    );
    expect(parseFilenameFromDisposition("", "fallback.txt")).toBe("fallback.txt");
    expect(parseFilenameFromDisposition(null, "fallback.txt")).toBe("fallback.txt");
  });
});
