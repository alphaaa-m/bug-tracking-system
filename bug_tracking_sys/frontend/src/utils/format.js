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
