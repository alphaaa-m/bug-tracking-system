/**
 * Helpers for turning API error envelopes into form-friendly messages.
 */

export function extractFieldErrors(error) {
  const details = error?.details;
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return {};
  }

  const result = {};
  for (const [field, value] of Object.entries(details)) {
    if (Array.isArray(value)) {
      result[field] = value.map((item) => String(item)).join(" ");
    } else if (typeof value === "string" || typeof value === "number") {
      result[field] = String(value);
    }
  }
  return result;
}

export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (error && typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }
  return fallback;
}
