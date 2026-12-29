import { Link } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import { getRoleDefinition, isAdministrator } from "../auth/roles.js";

/**
 * Role-specific placeholder dashboard. Full project, bug, scanning, reporting
 * and notification features are implemented in later phases.
 */
export default function DashboardPage({ roleDefinition = null }) {
  const { user } = useAuth();
  const definition = roleDefinition || getRoleDefinition(user?.role);

  if (!definition) {
    return (
      <section className="dashboard-page" aria-labelledby="dashboard-title">
        <h1 id="dashboard-title">Dashboard</h1>
        <p>Your account role does not have a configured workspace.</p>
      </section>
    );
  }

  return (
    <section className="dashboard-page" aria-labelledby="dashboard-title">
      <span className="eyebrow">{definition.label} workspace</span>
      <h1 id="dashboard-title">{definition.label} Dashboard</h1>
      <p className="dashboard-lead">
        Welcome, <strong>{user?.username}</strong>. {definition.description}
      </p>

      <div className="alert alert-info">
        This is the {definition.label} dashboard placeholder. Bugs, code scanning, comments,
        reports and notifications are implemented in later phases.
      </div>

      <div className="features-grid" aria-label={`${definition.label} planned workspace modules`}>
        {definition.focus.map((item) => (
          <article className="feature-card" key={item.title}>
            <span className="planned-tag">Planned for a later phase</span>
            <h2>{item.title}</h2>
            <p>{item.description}</p>
          </article>
        ))}
      </div>

      <div className="dashboard-actions">
        <Link to="/projects" className="button button-primary">
          Open Projects
        </Link>
        {isAdministrator(user) && (
          <Link to="/admin/users" className="button button-secondary">
            Open User Management
          </Link>
        )}
      </div>
    </section>
  );
}
