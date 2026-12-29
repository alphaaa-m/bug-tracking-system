import { apiClient, getCookie } from "./client.js";

/**
 * Fetch a CSRF cookie and return the token supplied by the backend.
 */
export async function ensureCsrfToken() {
  const data = await apiClient.get("auth/csrf/");
  return data?.csrfToken || getCookie("csrftoken");
}

/**
 * Authenticate using username or email plus password.
 * A fresh CSRF token is requested before the unsafe login request.
 */
export async function login(credentials) {
  const csrfToken = await ensureCsrfToken();
  return apiClient.post("auth/login/", credentials, {
    headers: csrfToken ? { "X-CSRFToken": csrfToken } : {},
  });
}

/**
 * End the current Django session. Cookies are sent automatically because the
 * shared API client always uses credentials: "include".
 */
export async function logout() {
  let csrfToken = getCookie("csrftoken");
  if (!csrfToken) {
    csrfToken = await ensureCsrfToken();
  }
  return apiClient.post("auth/logout/", null, {
    headers: csrfToken ? { "X-CSRFToken": csrfToken } : {},
  });
}

/**
 * Retrieve the currently authenticated user from the session cookie.
 */
export function getCurrentUser() {
  return apiClient.get("auth/me/");
}
