import { useHealthCheck } from "../hooks/useHealthCheck.js";
import ConnectionStatus from "../components/ConnectionStatus.jsx";

export default function HomePage() {
  const health = useHealthCheck();

  return (
    <div className="home-page">
      <section className="hero" aria-labelledby="project-title">
        <span className="eyebrow">Software Engineering Project</span>
        <h1 id="project-title">Bug Tracking and Automated Python Code Analysis System</h1>
        <p className="hero-description">
          A centralized platform for reporting, assigning, tracking, and resolving software bugs.
          It combines role-based bug management with automated static analysis of uploaded Python
          files using Pylint, Pyflakes, and Bandit to surface common errors, code-quality issues,
          and potential security risks.
        </p>
      </section>

      <section aria-labelledby="connection-heading" className="status-section">
        <ConnectionStatus health={health} />
      </section>

      <section className="features-grid" aria-label="Planned system capabilities">
        <article className="feature-card">
          <h2>Bug Tracking</h2>
          <p>
            Report bugs, attach evidence, assign developers, and follow each issue through a
            clear verification workflow.
          </p>
        </article>
        <article className="feature-card">
          <h2>Automated Code Analysis</h2>
          <p>
            Upload Python source files for static analysis with Pylint, Pyflakes, and Bandit.
            Findings link to generated bug reports.
          </p>
        </article>
        <article className="feature-card">
          <h2>Visibility &amp; History</h2>
          <p>
            Keep teams aligned with audit history, comments, notifications, filters, and
            role-specific dashboards.
          </p>
        </article>
      </section>

      <p className="scope-note">
        Phase 1 provides the project foundation: the Django REST API, PostgreSQL connectivity,
        and this React application. Additional features arrive in later phases.
      </p>
    </div>
  );
}
