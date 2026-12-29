import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import { createProject, getProject, updateProject } from "../api/projects.js";

const EMPTY_FORM = {
  name: "",
  project_key: "",
  description: "",
  start_date: "",
  end_date: "",
};

const FIELD_NAMES = [
  "name",
  "project_key",
  "description",
  "start_date",
  "end_date",
];

export default function ProjectFormPage() {
  const { projectId } = useParams();
  const isEdit = Boolean(projectId);
  const navigate = useNavigate();

  const [values, setValues] = useState({ ...EMPTY_FORM });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState("");

  const loadProject = useCallback(async () => {
    if (!isEdit) {
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const project = await getProject(projectId);
      setValues({
        name: project.name || "",
        project_key: project.project_key || "",
        description: project.description || "",
        start_date: project.start_date || "",
        end_date: project.end_date || "",
      });
    } catch (error) {
      setLoadError(getErrorMessage(error, "Unable to load project."));
    } finally {
      setLoading(false);
    }
  }, [isEdit, projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  function updateField(field, value) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const nextErrors = {};
    const name = values.name.trim();
    const projectKey = values.project_key.trim();

    if (!name) {
      nextErrors.name = "Project name is required.";
    }
    if (!projectKey) {
      nextErrors.project_key = "Project key is required.";
    }
    if (!values.start_date) {
      nextErrors.start_date = "Start date is required.";
    }
    if (
      values.end_date &&
      values.start_date &&
      values.end_date < values.start_date
    ) {
      nextErrors.end_date = "End date cannot be earlier than start date.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const payload = {
      name,
      project_key: projectKey,
      description: values.description.trim(),
      start_date: values.start_date,
      end_date: values.end_date || null,
    };

    setSaving(true);
    try {
      const saved = isEdit
        ? await updateProject(projectId, payload)
        : await createProject(payload);
      navigate(`/projects/${saved.id}`, {
        replace: true,
        state: {
          flash: isEdit
            ? `Project ${saved.name} updated.`
            : `Project ${saved.name} created.`,
        },
      });
    } catch (error) {
      const serverFields = extractFieldErrors(error);
      const mapped = {};
      for (const field of FIELD_NAMES) {
        if (serverFields[field]) {
          mapped[field] = serverFields[field];
        }
      }
      setFieldErrors(mapped);
      if (serverFields.detail || serverFields.non_field_errors) {
        setFormError(serverFields.detail || serverFields.non_field_errors);
      } else if (Object.keys(mapped).length === 0) {
        setFormError(getErrorMessage(error, "Unable to save project."));
      }
    } finally {
      setSaving(false);
    }
  }

  if (isEdit && loading) {
    return (
      <div className="project-form-page">
        <p className="loading-message" role="status">
          Loading project&hellip;
        </p>
      </div>
    );
  }

  if (isEdit && loadError) {
    return (
      <div className="project-form-page">
        <span className="eyebrow">Projects</span>
        <h1>Edit project</h1>
        <div className="alert alert-error" role="alert">
          <p>{loadError}</p>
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
      </div>
    );
  }

  const heading = isEdit ? "Edit project" : "Create project";

  return (
    <div className="project-form-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Projects</span>
          <h1>{heading}</h1>
          <p className="page-lead">
            {isEdit
              ? "Update the project details. Changes are validated by the backend."
              : "Create a project with a unique key and a valid schedule."}
          </p>
        </div>
      </div>

      <section className="panel project-form-panel" aria-label={heading}>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}

        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="project-name">Project name</label>
            <input
              id="project-name"
              name="name"
              type="text"
              value={values.name}
              onChange={(event) => updateField("name", event.target.value)}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "project-name-error" : undefined}
              disabled={saving}
            />
            {fieldErrors.name && (
              <p id="project-name-error" className="field-error">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="project-key">Project key</label>
            <input
              id="project-key"
              name="project_key"
              type="text"
              value={values.project_key}
              onChange={(event) => updateField("project_key", event.target.value)}
              aria-invalid={Boolean(fieldErrors.project_key)}
              aria-describedby={
                fieldErrors.project_key ? "project-key-error" : "project-key-hint"
              }
              disabled={saving}
            />
            <p id="project-key-hint" className="field-hint">
              A unique identifier for the project, for example BUG-TRACKER.
            </p>
            {fieldErrors.project_key && (
              <p id="project-key-error" className="field-error">
                {fieldErrors.project_key}
              </p>
            )}
          </div>

          <div className="form-field form-field-wide">
            <label htmlFor="project-description">Description</label>
            <textarea
              id="project-description"
              name="description"
              rows={4}
              value={values.description}
              onChange={(event) => updateField("description", event.target.value)}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={
                fieldErrors.description ? "project-description-error" : undefined
              }
              disabled={saving}
            />
            {fieldErrors.description && (
              <p id="project-description-error" className="field-error">
                {fieldErrors.description}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="project-start-date">Start date</label>
            <input
              id="project-start-date"
              name="start_date"
              type="date"
              value={values.start_date}
              onChange={(event) => updateField("start_date", event.target.value)}
              aria-invalid={Boolean(fieldErrors.start_date)}
              aria-describedby={
                fieldErrors.start_date ? "project-start-date-error" : undefined
              }
              disabled={saving}
            />
            {fieldErrors.start_date && (
              <p id="project-start-date-error" className="field-error">
                {fieldErrors.start_date}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="project-end-date">End date (optional)</label>
            <input
              id="project-end-date"
              name="end_date"
              type="date"
              value={values.end_date}
              onChange={(event) => updateField("end_date", event.target.value)}
              aria-invalid={Boolean(fieldErrors.end_date)}
              aria-describedby={
                fieldErrors.end_date ? "project-end-date-error" : undefined
              }
              disabled={saving}
            />
            {fieldErrors.end_date && (
              <p id="project-end-date-error" className="field-error">
                {fieldErrors.end_date}
              </p>
            )}
          </div>

          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={saving}>
              {saving ? "Saving\u2026" : isEdit ? "Save changes" : "Create project"}
            </button>
            <Link
              to={isEdit ? `/projects/${projectId}` : "/projects"}
              className="button button-secondary"
            >
              Cancel
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
