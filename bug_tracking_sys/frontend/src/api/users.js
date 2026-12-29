import { apiClient } from "./client.js";

/**
 * Administrator-only user management API calls.
 */

export async function listUsers(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";
  const data = await apiClient.get(`users/${suffix}`);
  return data?.results || [];
}

export async function createUser(payload) {
  const data = await apiClient.post("users/", payload);
  return data?.user || data;
}

export async function updateUser(userId, payload) {
  const data = await apiClient.patch(`users/${userId}/`, payload);
  return data?.user || data;
}

export async function activateUser(userId) {
  const data = await apiClient.post(`users/${userId}/activate/`);
  return data?.user || data;
}

export async function deactivateUser(userId) {
  const data = await apiClient.post(`users/${userId}/deactivate/`);
  return data?.user || data;
}
