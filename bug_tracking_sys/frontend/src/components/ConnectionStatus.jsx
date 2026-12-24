import { getApiBaseUrl } from "../api/client.js";

const STATUS_CONTENT = {
  loading: {
    label: "Checking connection\u2026",
    tone: "loading",
    heading: "Checking backend connection",
  },
  connected: {
    label: "Connected",
    tone: "success",
    heading: "Backend and database are connected",
  },
  degraded: {
    label: "Database unavailable",
    tone: "warning",
    heading: "Backend reachable, database unavailable",
  },
  error: {
    label: "Backend unreachable",
    tone: "error",
    heading: "Unable to connect to the backend",
  },
};

function safeApiBaseUrl() {
  try {
    return getApiBaseUrl();
  } catch {
    return "Not configured (set VITE_API_BASE_URL)";
  }
}

function formatTimestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

function DatabaseLabel({ engine }) {
  if (!engine) {
    return "Unknown";
  }
  return engine === "postgresql" ? "PostgreSQL" : engine;
}

export default function ConnectionStatus({ health }) {
  const { status, data, error, retry } = health;
  const content = STATUS_CONTENT[status] || STATUS_CONTENT.error;
  const isLoading = status === "loading";

  return (
    <div
      className={`status-card status-${content.tone}`}
      data-testid="connection-status"
      data-status={status}
      aria-live="polite"
      aria-busy={isLoading}
    >
      <div className="status-header">
        <div>
          <span className="status-eyebrow">System health</span>
          <h2 id="connection-heading" className="status-heading">
            {content.heading}
          </h2>
        </div>
        <span className={`status-badge status-badge-${content.tone}`}>
          {isLoading && <span className="spinner" aria-hidden="true" />}
          {content.label}
        </span>
      </div>

      {isLoading && (
        <p className="status-message">
          Checking the backend health endpoint and database connectivity&hellip;
        </p>
      )}

      {status === "connected" && data && (
        <>
          <p className="status-message">{data.message || "Backend and database are healthy."}</p>
          <dl className="status-details">
            <div>
              <dt>Service</dt>
              <dd>{data.service}</dd>
            </div>
            <div>
              <dt>API version</dt>
              <dd>{data.api_version}</dd>
            </div>
            <div>
              <dt>Database</dt>
              <dd data-testid="database-value">
                <DatabaseLabel engine={data.database?.engine} /> &middot; Connected
              </dd>
            </div>
            <div>
              <dt>Last checked</dt>
              <dd>{formatTimestamp(data.timestamp)}</dd>
            </div>
          </dl>
        </>
      )}

      {status === "degraded" && data && (
        <>
          <p className="status-message">
            The backend is running, but its database check failed.{" "}
            {data.database?.detail || "The database is currently unavailable."}
          </p>
          <dl className="status-details">
            <div>
              <dt>Service</dt>
              <dd>{data.service}</dd>
            </div>
            <div>
              <dt>Database</dt>
              <dd data-testid="database-value">
                <DatabaseLabel engine={data.database?.engine} /> &middot; Unavailable
              </dd>
            </div>
            <div>
              <dt>Last checked</dt>
              <dd>{formatTimestamp(data.timestamp)}</dd>
            </div>
          </dl>
        </>
      )}

      {status === "error" && (
        <p className="status-message status-error-message">
          {error?.message || "Unable to reach the backend server. Please try again."}
        </p>
      )}

      <div className="status-footer">
        <span className="endpoint-label">
          Endpoint: <code>{safeApiBaseUrl()}/health/</code>
        </span>
        <button
          type="button"
          className="button button-secondary"
          onClick={retry}
          disabled={isLoading}
        >
          {isLoading ? "Checking\u2026" : "Retry connection"}
        </button>
      </div>
    </div>
  );
}
