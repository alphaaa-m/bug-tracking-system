import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient, getApiBaseUrl, request } from "./client.js";

const BASE_URL = "http://localhost:8000/api/v1";

function mockResponse(body, { status = 200, contentType = "application/json" } = {}) {
  const ok = status >= 200 && status < 300;
  return {
    ok,
    status,
    headers: {
      get: (name) => (name.toLowerCase() === "content-type" ? contentType : null),
    },
    json: vi.fn().mockResolvedValue(body),
    text: vi.fn().mockResolvedValue(typeof body === "string" ? body : JSON.stringify(body)),
  };
}

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
});

describe("getApiBaseUrl", () => {
  it("returns the configured base URL without trailing slashes", () => {
    vi.stubEnv("VITE_API_BASE_URL", `${BASE_URL}///`);
    expect(getApiBaseUrl()).toBe(BASE_URL);
  });

  it("throws a configuration error when the variable is missing or blank", () => {
    vi.stubEnv("VITE_API_BASE_URL", "   ");
    expect(() => getApiBaseUrl()).toThrowError(ApiError);
    try {
      getApiBaseUrl();
    } catch (error) {
      expect(error.code).toBe("configuration_error");
    }
  });
});

describe("request", () => {
  it("sends a GET request to the configured URL and returns parsed JSON", async () => {
    const payload = { status: "ok" };
    const fetchMock = vi.fn().mockResolvedValue(mockResponse(payload));
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiClient.get("health/");

    expect(result).toEqual(payload);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/health/`);
    expect(init.method).toBe("GET");
    expect(init.headers.Accept).toBe("application/json");
    expect(init.credentials).toBe("include");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("normalizes leading slashes in the path", async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockResponse({}));
    vi.stubGlobal("fetch", fetchMock);

    await request("/health/");

    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/health/`);
  });

  it("serializes JSON bodies for POST requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockResponse({ id: 1 }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiClient.post("items/", { name: "Demo" });

    expect(result).toEqual({ id: 1 });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ name: "Demo" }));
  });

  it("maps an API error envelope to ApiError", async () => {
    const envelope = {
      error: {
        code: "validation_error",
        message: "Request validation failed.",
        details: { name: ["This field is required."] },
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse(envelope, { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiClient.post("items/", {})).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      code: "validation_error",
      message: "Request validation failed.",
      details: { name: ["This field is required."] },
    });
  });

  it("preserves the response payload on HTTP errors (health 503 case)", async () => {
    const healthFailure = {
      status: "error",
      service: "bug-tracking-system-api",
      database: { status: "error", engine: "postgresql", detail: "Database connection failed." },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse(healthFailure, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      await request("health/");
      throw new Error("Expected request to reject");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(503);
      expect(error.data).toEqual(healthFailure);
    }
  });

  it("falls back to a status-based message for non-JSON errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse("Bad Gateway", { status: 502, contentType: "text/plain" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(request("health/")).rejects.toMatchObject({
      status: 502,
      code: "http_error",
      message: "Request failed with status 502.",
    });
  });

  it("reports network failures with a friendly error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(request("health/")).rejects.toMatchObject({
      name: "ApiError",
      code: "network_error",
      status: 0,
    });
  });

  it("times out slow requests", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener("abort", () => {
              reject(new DOMException("The operation was aborted.", "AbortError"));
            });
          }),
      ),
    );

    const promise = request("health/", { timeoutMs: 100 });
    const expectation = expect(promise).rejects.toMatchObject({ code: "timeout" });
    await vi.advanceTimersByTimeAsync(100);
    await expectation;
  });

  it("rejects when the API URL is not configured", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(request("health/")).rejects.toMatchObject({ code: "configuration_error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
