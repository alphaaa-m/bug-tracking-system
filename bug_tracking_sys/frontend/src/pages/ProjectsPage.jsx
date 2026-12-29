import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { getErrorMessage } from "../api/errors.js";
import { listProjects } from "../api/projects.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { isAdministrator } from "../auth/roles.js";
import { formatDate } from "../utils/format.js";

export default function ProjectsPage() {
  const { user } = useAuth();
  const canManage = isAdministrator(user);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await listProjects();
      setProjects(list);
    } catch (error) {
      setLoadError(getErrorMessage(error, "Unable to load projects."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  return (
    <section className="projects-page" aria-labelledby="projects-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow">Workspace</span>
          <h1 id="projects-heading">Projects</h1>
          <p className="page-lead">
            {canManage
              ? "Create and manage projects, their members, and their modules."
              : "View the projects you are authorized to access, including their members and modules."}
          </p>
        </div>
        {canManage && (
          <Link to="/projects/new" className="button button-primary">
            Create project
          </Link>
        )}
      </div>

      <section className="panel" aria-labelledby="project-list-heading">
        <div className="panel-header">
          <h2 id="project-list-heading">Authorized projects</h2>
          {!loading && !loadError && (
            <span className="panel-count">{projects.length} total</span>
          )}
        </div>

        {loading && (
          <p className="loading-message" role="status">
            Loading projects&hellip;
          </p>
        )}

        {!loading && loadError && (
          <div className="alert alert-error" role="alert">
            <p>{loadError}</p>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={loadProjects}
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !loadError && projects.length === 0 && (
          <div className="empty-state-panel">
            <p className="empty-state">
              {canManage
                ? "No projects have been created yet."
                : "No projects are assigned to you yet."}
            </p>
            {canManage ? (
              <Link to="/projects/new" className="button button-primary button-small">
                Create the first project
              </Link>
            ) : (
              <p className="field-hint">
                Ask an Administrator to add you as a member of a project.
              </p>
            )}
          </div>
        )}

        {!loading && !loadError && projects.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Key</th>
                  <th scope="col">Description</th>
                  <th scope="col">Start date</th>
                  <th scope="col">End date</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project.id}>
                    <td>
                      <Link
                        to={`/projects/${project.id}`}
                        className="project-name-link"
                      >
                        {project.name}
                      </Link>
                    </td>
                    <td>
                      <span className="project-key-badge">
                        {project.project_key}
                      </span>
                    </td>
                    <td>{project.description || "\u2014"}</td>
                    <td>{formatDate(project.start_date)}</td>
                    <td>{project.end_date ? formatDate(project.end_date) : "Not set"}</td>
                    <td>
                      <div className="table-actions">
                        <Link
                          to={`/projects/${project.id}`}
                          className="button button-secondary button-small"
                          aria-label={`View ${project.name}`}
                        >
                          View
                        </Link>
                        {canManage && (
                          <Link
                            to={`/projects/${project.id}/edit`}
                            className="button button-secondary button-small"
                            aria-label={`Edit ${project.name}`}
                          >
                            Edit
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
