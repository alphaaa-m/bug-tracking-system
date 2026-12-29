import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleDefinition } from "../auth/roles.js";

const PROJECT_NAME = "Bug Tracking and Automated Python Code Analysis System";

export default function Layout() {
  const { status, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const returnPathRef = useRef(null);

  const isAuthenticated = status === "authenticated" && Boolean(user) && !loggingOut;
  const roleDefinition = isAuthenticated ? getRoleDefinition(user.role) : null;

  function handleLogout() {
    returnPathRef.current = location.pathname;
    setLoggingOut(true);
    setLogoutError("");
    // Navigate away from protected routes before the auth state is cleared so
    // ProtectedRoute does not redirect the signing-out user to /login.
    navigate("/", { replace: true });
  }

  useEffect(() => {
    if (!loggingOut || location.pathname !== "/") {
      return undefined;
    }

    let cancelled = false;

    async function finishLogout() {
      try {
        await logout();
        if (!cancelled) {
          returnPathRef.current = null;
          setLoggingOut(false);
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        setLogoutError(error?.message || "Unable to log out. Please try again.");
        setLoggingOut(false);
        const returnPath = returnPathRef.current;
        returnPathRef.current = null;
        if (returnPath && returnPath !== "/") {
          navigate(returnPath, { replace: true });
        }
      }
    }

    finishLogout();
    return () => {
      cancelled = true;
    };
  }, [loggingOut, location.pathname, logout, navigate]);

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner">
          <NavLink to="/" className="brand" aria-label="Go to home page">
            <span className="brand-mark" aria-hidden="true">
              BT
            </span>
            <span className="brand-text">
              <span className="brand-title">Bug Tracker</span>
              <span className="brand-subtitle">Automated Python Code Analysis</span>
            </span>
          </NavLink>

          {isAuthenticated ? (
            <div className="header-session">
              <nav className="site-nav" aria-label="Primary navigation">
                {(roleDefinition?.nav || []).map((item) =>
                  item.planned ? (
                    <span
                      key={item.label}
                      className="nav-link nav-link-planned"
                      aria-disabled="true"
                      title="Planned for a later phase"
                    >
                      {item.label}
                    </span>
                  ) : (
                    <NavLink
                      key={item.label}
                      to={item.to}
                      end={Boolean(item.end)}
                      className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                    >
                      {item.label}
                    </NavLink>
                  ),
                )}
              </nav>
              <div className="header-user">
                <span className="user-chip">
                  <span className="user-chip-name">{user.username}</span>
                  <span className="user-chip-role">
                    {roleDefinition?.label || user.role_display || user.role}
                  </span>
                </span>
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? "Logging out\u2026" : "Logout"}
                </button>
              </div>
            </div>
          ) : (
            <nav className="site-nav" aria-label="Primary navigation">
              <NavLink
                to="/"
                end
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              >
                Home
              </NavLink>
              <NavLink
                to="/login"
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              >
                Login
              </NavLink>
            </nav>
          )}
        </div>
        {logoutError && (
          <div className="container">
            <p className="header-alert" role="alert">
              {logoutError}
            </p>
          </div>
        )}
      </header>

      <main className="site-main">
        <div className="container">
          <Outlet />
        </div>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>{PROJECT_NAME}</span>
          <span>Phase 2 &middot; Authentication &amp; Role-Based Access</span>
        </div>
      </footer>
    </div>
  );
}
