import { useEffect } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { useAuth } from "./AuthContext.jsx";
import { getDashboardPath, getRoleLabel } from "./roles.js";

function AccessDenied({ user }) {
  return (
    <section className="access-denied" role="alert" aria-labelledby="access-denied-heading">
      <span className="eyebrow">403 &middot; Forbidden</span>
      <h1 id="access-denied-heading">Access denied</h1>
      <p>
        Your role ({getRoleLabel(user?.role)}) does not have permission to view this page.
      </p>
      <Link to={getDashboardPath(user?.role)} className="button button-primary">
        Go to your dashboard
      </Link>
    </section>
  );
}

/**
 * Client-side route guard. This improves navigation UX only; Django enforces
 * every permission independently on the API.
 */
export default function ProtectedRoute({ children, allowedRoles = null }) {
  const { status, user, error, checkSession } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (status === "unknown") {
      checkSession();
    }
  }, [status, checkSession]);

  if (status === "unknown" || status === "checking") {
    return (
      <section className="session-check" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <h1>Checking your session&hellip;</h1>
        <p>Verifying your secure session with the backend.</p>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section className="session-check" role="alert">
        <h1>Unable to verify your session</h1>
        <p>{error?.message || "Check the backend connection and try again."}</p>
        <button type="button" className="button button-primary" onClick={checkSession}>
          Retry session check
        </button>
      </section>
    );
  }

  if (status !== "authenticated" || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <AccessDenied user={user} />;
  }

  return children;
}

export { AccessDenied };
