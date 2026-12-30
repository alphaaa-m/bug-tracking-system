import { apiClient, downloadFile } from "./client.js";

/**
 * Bug reporting, search, attachment, and duplicate-suggestion API calls
 * (Phase 4). Django independently enforces project visibility, role, and
 * upload rules on every endpoint.
 */

const DEFAULT_PAGE_SIZE = 20;

function buildQueryString(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null) {
      continue;
    }
    const text = String(value).trim();
    if (text === "") {
      continue;
    }
    params.set(key, text);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function listBugs(filters = {}) {
  const data = await apiClient.get(`bugs/${buildQueryString(filters)}`);
  return {
    count: data?.count ?? 0,
    page: data?.page ?? 1,
    pageSize: data?.page_size ?? DEFAULT_PAGE_SIZE,
    totalPages: data?.total_pages ?? 0,
    next: data?.next ?? null,
    previous: data?.previous ?? null,
    results: data?.results || [],
  };
}

export async function getBug(bugId) {
  const data = await apiClient.get(`bugs/${bugId}/`);
  return data?.bug || data;
}

export async function createBug(payload) {
  const data = await apiClient.post("bugs/", payload);
  return data?.bug || data;
}

export async function updateBug(bugId, payload) {
  const data = await apiClient.patch(`bugs/${bugId}/`, payload);
  return data?.bug || data;
}

export async function checkDuplicateBugs(payload) {
  const data = await apiClient.post("bugs/check-duplicates/", payload);
  return {
    count: data?.count ?? 0,
    suggestions: data?.suggestions || data?.results || [],
    advisory: data?.advisory ?? true,
    message: data?.message || "",
  };
}

export async function getBugFilterOptions() {
  const data = await apiClient.get("bugs/filter-options/");
  const limits = data?.attachment_limits || {};
  return {
    projects: data?.projects || [],
    modules: data?.modules || [],
    assignees: data?.assignees || [],
    statuses: data?.statuses || [],
    severities: data?.severities || [],
    priorities: data?.priorities || [],
    sourceTypes: data?.source_types || [],
    attachmentLimits: {
      allowedExtensions: limits.allowed_extensions || [
        "png",
        "jpg",
        "jpeg",
        "pdf",
        "txt",
      ],
      maxSizeBytes: limits.max_size_bytes ?? 5 * 1024 * 1024,
      maxFilesPerBug: limits.max_files_per_bug ?? 10,
    },
  };
}

export async function listBugAttachments(bugId) {
  const data = await apiClient.get(`bugs/${bugId}/attachments/`);
  return data?.results || [];
}

export async function uploadBugAttachments(bugId, files) {
  const list = Array.from(files || []);
  const formData = new FormData();
  for (const file of list) {
    formData.append("files", file, file.name);
  }
  const data = await apiClient.post(`bugs/${bugId}/attachments/`, formData, {
    timeoutMs: 30000,
  });
  return data?.attachments || [];
}

export async function downloadBugAttachment(bugId, attachmentId, fallbackFilename) {
  return downloadFile(
    `bugs/${bugId}/attachments/${attachmentId}/download/`,
    { fallbackFilename: fallbackFilename || "attachment", timeoutMs: 30000 },
  );
}
