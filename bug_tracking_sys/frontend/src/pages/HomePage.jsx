import { useState } from "react";
import { Link } from "react-router-dom";

import ConnectionStatus from "../components/ConnectionStatus.jsx";
import WelcomeModal from "../components/WelcomeModal.jsx";
import { getCourseInfo } from "../config/projectInfo.js";
import { useHealthCheck } from "../hooks/useHealthCheck.js";

const FEATURES = [
  "Project and module management with membership-based visibility and Administrator-only changes.",
  "Role-based bug reporting, assignment, and verification workflow.",
  "Automated static analysis of uploaded Python files with Pylint, Pyflakes, and Bandit.",
  "Secure session authentication with five roles: Tester, Developer, Team Lead, Manager, and Administrator.",
  "Administrator user management with account activation, deactivation, and role assignment.",
  "Bug workflow, comments, audit history, search, filtering, dashboards, reports, and notifications arrive in later phases.",
];

export default function HomePage() {
  const health = useHealthCheck();
  const [activeModal, setActiveModal] = useState(null);
  const courseInfo = getCourseInfo();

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
        <div className="hero-actions">
          <Link to="/login" className="button button-primary">
            Login
          </Link>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setActiveModal("features")}
          >
            Features
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setActiveModal("about")}
          >
            About Project
          </button>
        </div>
      </section>

      <section aria-labelledby="connection-heading" className="status-section">
        <ConnectionStatus health={health} />
      </section>

      <section className="features-grid" aria-label="System capabilities">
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

      <section className="course-info" aria-labelledby="course-info-heading">
        <span className="eyebrow">Academic details</span>
        <h2 id="course-info-heading">Course Information</h2>
        <dl className="course-info-grid">
          <div>
            <dt>Course name</dt>
            <dd>{courseInfo.courseName}</dd>
          </div>
          <div>
            <dt>Instructor name</dt>
            <dd>{courseInfo.instructorName}</dd>
          </div>
          <div>
            <dt>Group members</dt>
            <dd>
              {courseInfo.groupMembers.length > 0 ? (
                <ul className="member-list">
                  {courseInfo.groupMembers.map((member) => (
                    <li key={member}>{member}</li>
                  ))}
                </ul>
              ) : (
                "Not configured"
              )}
            </dd>
          </div>
        </dl>
      </section>

      <p className="scope-note">
        Phase 2 adds secure session authentication, five user roles, role-based backend
        permissions, and an Administrator user management interface. Phase 3 adds project and
        module management with project membership visibility. Bug workflow, code scanning,
        dashboards, and notifications arrive in later phases.
      </p>

      {activeModal === "features" && (
        <WelcomeModal title="System Features" onClose={() => setActiveModal(null)}>
          <ul className="modal-list">
            {FEATURES.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </WelcomeModal>
      )}

      {activeModal === "about" && (
        <WelcomeModal title="About Project" onClose={() => setActiveModal(null)}>
          <p>
            The Bug Tracking and Automated Python Code Analysis System centralizes bug
            reporting, assignment, tracking, and resolution for software teams.
          </p>
          <p>
            It supports five roles &mdash; Tester, Developer, Team Lead, Manager, and
            Administrator &mdash; each with clearly defined responsibilities and backend-enforced
            permissions.
          </p>
          <p>
            Automated code analysis uses Pylint, Pyflakes, and Bandit to detect common Python
            errors, code-quality issues, and potential security risks. Static analysis is an
            assistance tool: it cannot guarantee detection of every logical error, runtime
            failure, or vulnerability, and results may include false positives.
          </p>
        </WelcomeModal>
      )}
    </div>
  );
}
