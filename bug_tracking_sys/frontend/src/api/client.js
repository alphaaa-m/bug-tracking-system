/**
 * Reusable JSON API client.
 *
 * The backend base URL is read from the VITE_API_BASE_URL environment
 * variable so no environment-specific URL is hardcoded in the source.
 */

const DEFAULT_TIMEOUT_MS = 10000;

export class ApiError extends Error {
  constructor(message, { status = 0, code = "api_error", details = null, data = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.data = data;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);

/**
 * Read a cookie value by name. Only the non-sensitive CSRF cookie is read by
 * the frontend; the session identifier lives in an HttpOnly cookie.
 */
export function getCookie(name) {
  if (typeof document === "undefined" || !document.cookie) {
    return null;
  }
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (part.startsWith(prefix)) {
      try {
        return decodeURIComponent(part.slice(prefix.length));
      } catch {
        return part.slice(prefix.length);
      }
    }
  }
  return null;
}

/**
 * Resolve and normalize the configured API base URL.
 * Throws an ApiError if the variable is missing or malformed.
 */
export function getApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL;

  if (typeof configured !== "string" || configured.trim() === "") {
    throw new ApiError(
      "The frontend API URL is not configured. Set VITE_API_BASE_URL in frontend/.env.",
      { code: "configuration_error" },
    );
  }

  return configured.trim().replace(/\/+$/, "");
}

/**
 * Perform a JSON request against the backend API.
 *
 * @param {string} path - Endpoint path relative to the API base URL.
 * @param {object} [options]
 * @param {string} [options.method="GET"]
 * @param {object|null} [options.body]
 * @param {object} [options.headers]
 * @param {AbortSignal} [options.signal]
 * @param {number} [options.timeoutMs]
 * @returns {Promise<any>} Parsed JSON response payload.
 */
export async function request(path, options = {}) {
  const {
    method = "GET",
    body = null,
    headers = {},
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;

  const baseUrl = getApiBaseUrl();
  const normalizedPath = String(path).replace(/^\/+/, "");
  const url = `${baseUrl}/${normalizedPath}`;

  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const handleExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener("abort", handleExternalAbort, { once: true });
    }
  }

  const requestHeaders = {
    Accept: "application/json",
    ...(body !== null ? { "Content-Type": "application/json" } : {}),
    ...headers,
  };

  if (!SAFE_METHODS.has(String(method).toUpperCase())) {
    const csrfToken = getCookie("csrftoken");
    if (csrfToken && !requestHeaders["X-CSRFToken"] && !requestHeaders["X-CSRF-Token"]) {
      requestHeaders["X-CSRFToken"] = csrfToken;
    }
  }

  try {
    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      credentials: "include",
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const contentType = response.headers?.get?.("content-type") || "";
    let payload = null;

    if (contentType.includes("application/json")) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    } else {
      const text = await response.text().catch(() => "");
      payload = text || null;
    }

    if (!response.ok) {
      const errorEnvelope =
        payload && typeof payload === "object" && payload.error ? payload.error : null;

      throw new ApiError(
        errorEnvelope?.message || `Request failed with status ${response.status}.`,
        {
          status: response.status,
          code: errorEnvelope?.code || "http_error",
          details: errorEnvelope?.details ?? null,
          data: payload,
        },
      );
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error?.name === "AbortError") {
      if (timedOut) {
        throw new ApiError(
          "The request timed out. Please check the backend connection and try again.",
          { code: "timeout" },
        );
      }
      throw new ApiError("The request was cancelled.", { code: "request_aborted" });
    }

    throw new ApiError(
      "Unable to reach the backend server. Check that Django is running and VITE_API_BASE_URL is correct.",
      { code: "network_error" },
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", handleExternalAbort);
    }
  }
}

export const apiClient = {
  get: (path, options = {}) => request(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) => request(path, { ...options, method: "POST", body }),
  put: (path, body, options = {}) => request(path, { ...options, method: "PUT", body }),
  patch: (path, body, options = {}) => request(path, { ...options, method: "PATCH", body }),
  delete: (path, options = {}) => request(path, { ...options, method: "DELETE" }),
};
