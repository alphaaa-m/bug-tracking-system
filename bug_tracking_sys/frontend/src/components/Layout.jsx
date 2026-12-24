import { NavLink, Outlet } from "react-router-dom";

const PROJECT_NAME = "Bug Tracking and Automated Python Code Analysis System";

export default function Layout() {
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

          <nav className="site-nav" aria-label="Primary navigation">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              Home
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="site-main">
        <div className="container">
          <Outlet />
        </div>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>{PROJECT_NAME}</span>
          <span>Phase 1 &middot; Project Foundation</span>
        </div>
      </footer>
    </div>
  );
}
