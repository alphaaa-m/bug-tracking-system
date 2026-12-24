import { apiClient } from "./client.js";

/**
 * Call the Django health-check endpoint.
 * Resolves with the health payload; rejects with ApiError on failure.
 */
export function getHealth(options = {}) {
  return apiClient.get("health/", options);
}
