import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";

import { getErrorMessage } from "../api/errors.js";
import {
  getProject,
  listProjectMembers,
  listProjectModules,
} from "../api/projects.js";
import { listUsers } from "../api/users.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { isAdministrator } from "../auth/roles.js";
import ProjectMembersPanel from "../components/ProjectMembersPanel.jsx";
import ProjectModulesPanel from "../components/ProjectModulesPanel.jsx";
import { formatDate } from "../utils/format.js";

export default function ProjectDetailsPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const canManage = isAdministrator(user);

  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [modules, setModules] = useState([]);
  const [activeUsers, setActiveUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [flash, setFlash] = useState(location.state?.flash || "");

  const loadProject = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [projectData, memberList, moduleList] = await Promise.all([
        getProject(projectId),
        listProjectMembers(projectId),
        listProjectModules(projectId),
      ]);

      let users = [];
      if (canManage) {
        const allUsers = await listUsers();
        users = allUsers.filter((account) => account.is_active);
      }

      setProject(projectData);
      setMembers(memberList);
      setModules(moduleList);
      setActiveUsers(users);
    } catch (error) {
      setProject(null);
      setLoadError(getErrorMessage(error, "Unable to load project."));
    } finally {
      setLoading(false);
    }
  }, [projectId, canManage]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  if (loading) {
    return (
      <section className="project-page" aria-labelledby="project-heading">
        <p className="loading-message" role="status">
          Loading project&hellip;
        </p>
      </section>
    );
  }

  if (loadError || !project) {
    return (
      <section className="project-page" aria-labelledby="project-heading">
        <span className="eyebrow">Project</span>
        <h1 id="project-heading">Project unavailable</h1>
        <div className="alert alert-error" role="alert">
          <p>{loadError || "Unable to load project."}</p>
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={loadProject}
          >
            Retry
          </button>
        </div>
        <Link to="/projects" className="button button-secondary">
          Back to projects
        </Link>
      </section>
    );
  }

  return (
    <section className="project-page" aria-labelledby="project-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow">Project</span>
          <h1 id="project-heading">{project.name}</h1>
          <p className="project-key-line">
            Key: <span className="project-key-badge">{project.project_key}</span>
          </p>
        </div>
        <div className="page-header-actions">
          <Link to="/projects" className="button button-secondary">
            Back to projects
          </Link>
          {canManage && (
            <Link
              to={`/projects/${project.id}/edit`}
              className="button button-primary"
            >
              Edit project
            </Link>
          )}
        </div>
      </div>

      {flash && (
        <div className="alert alert-success" role="status">
          {flash}
        </div>
      )}

      <section className="panel" aria-labelledby="project-overview-heading">
        <div className="panel-header">
          <h2 id="project-overview-heading">Project overview</h2>
        </div>
        <p className="project-description">
          {project.description || "No description provided."}
        </p>
        <dl className="detail-grid">
          <div>
            <dt>Project key</dt>
            <dd>{project.project_key}</dd>
          </div>
          <div>
            <dt>Start date</dt>
            <dd>{formatDate(project.start_date)}</dd>
          </div>
          <div>
            <dt>End date</dt>
            <dd>{project.end_date ? formatDate(project.end_date) : "Not set"}</dd>
          </div>
          <div>
            <dt>Created by</dt>
            <dd>{project.created_by_username || "Unknown"}</dd>
          </div>
        </dl>
      </section>

      <ProjectMembersPanel
        projectId={project.id}
        members={members}
        onMembersChange={setMembers}
        activeUsers={activeUsers}
        isAdmin={canManage}
      />

      <ProjectModulesPanel
        projectId={project.id}
        modules={modules}
        onModulesChange={setModules}
        isAdmin={canManage}
      />
    </section>
  );
}
