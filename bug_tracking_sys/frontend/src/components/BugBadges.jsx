export function SeverityBadge({ value, label }) {
  return (
    <span className={`badge badge-severity-${value || "unknown"}`}>
      {label || value || "\u2014"}
    </span>
  );
}

export function PriorityBadge({ value, label }) {
  return (
    <span className={`badge badge-priority-${value || "unknown"}`}>
      {label || value || "\u2014"}
    </span>
  );
}

export function StatusBadge({ value, label }) {
  return (
    <span className={`badge badge-status-${value || "unknown"}`}>
      {label || value || "\u2014"}
    </span>
  );
}
