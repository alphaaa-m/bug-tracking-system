const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Format an ISO date (YYYY-MM-DD) deterministically without timezone shifts.
 */
export function formatDate(value) {
  if (!value) {
    return "\u2014";
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!match) {
    return String(value);
  }
  const [, year, month, day] = match;
  const monthName = MONTH_NAMES[Number(month) - 1] || month;
  return `${monthName} ${Number(day)}, ${year}`;
}

/**
 * Format an ISO timestamp deterministically using its date and time parts
 * (as returned by the API) without browser timezone shifts.
 */
export function formatDateTime(value) {
  if (!value) {
    return "\u2014";
  }
  const match =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(String(value));
  if (!match) {
    return formatDate(value);
  }
  return `${formatDate(match[1])}, ${match[2]} UTC`;
}

/**
 * Format a byte count for attachment metadata and upload hints.
 */
export function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) {
    return "\u2014";
  }
  if (value < 1024) {
    return `${value} B`;
  }
  if (value < 1024 * 1024) {
    const kb = value / 1024;
    return `${Number.isInteger(kb) ? kb : kb.toFixed(1)} KB`;
  }
  const mb = value / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}
