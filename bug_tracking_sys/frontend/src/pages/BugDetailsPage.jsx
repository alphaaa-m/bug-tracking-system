import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";

import {
  getBug,
  getBugFilterOptions,
  listBugAttachments,
  updateBug,
} from "../api/bugs.js";
import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import {
  PriorityBadge,
  SeverityBadge,
  StatusBadge,
} from "../components/BugBadges.jsx";
import BugAttachmentsPanel from "../components/BugAttachmentsPanel.jsx";
import { formatDateTime } from "../utils/format.js";

const EDIT_FIELDS = [
  ["title", "Title"],
  ["description", "Description"],
  ["steps_to_reproduce", "Steps to reproduce"],
  ["expected_result", "Expected result"],
  ["actual_result", "Actual result"],
  ["environment", "Environment"],
];

const SERVER_FIELDS = [
  "module",
  "title",
  "description",
  "steps_to_reproduce",
  "expected_result",
  "actual_result",
  "severity",
  "priority",
  "environment",
];

const DEFAULT_LIMITS = {
  allowedExtensions: ["png", "jpg", "jpeg", "pdf", "txt"],
  maxSizeBytes: 5 * 1024 * 1024,
  maxFilesPerBug: 10,
};

function buildEditValues(bug) {
  return {
    module: bug.module ? String(bug.module) : "",
    title: bug.title || "",
    description: bug.description || "",
    steps_to_reproduce: bug.steps_to_reproduce || "",
    expected_result: bug.expected_result || "",
    actual_result: bug.actual_result || "",
    severity: bug.severity || "medium",
    priority: bug.priority || "medium",
    environment: bug.environment || "",
  };
}

export default function BugDetailsPage() {
  const { bugId } = useParams();
  const location = useLocation();
  const [flash, setFlash] = useState(location.state?.flash || "");
  const [flashType, setFlashType] = useState(location.state?.flashType || "success");

  const [bug, setBug] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadBug = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [bugData, attachmentList, optionData] = await Promise.all([
        getBug(bugId),
        listBugAttachments(bugId),
        getBugFilterOptions(),
      ]);
      setBug(bugData);
      setAttachments(attachmentList);
      setOptions(optionData);
    } catch (error) {
      setBug(null);
      setAttachments([]);
      setLoadError(getErrorMessage(error, "Unable to load bug."));
    } finally {
      setLoading(false);
    }
  }, [bugId]);

  useEffect(() => {
    loadBug();
  }, [loadBug]);

  useEffect(() => {
    if (bug) {
      setValues(buildEditValues(bug));
    }
  }, [bug]);

  function startEditing() {
    setValues(buildEditValues(bug));
    setFieldErrors({});
    setFormError("");
    setEditing(true);
  }

  function cancelEditing() {
    setValues(buildEditValues(bug));
    setFieldErrors({});
    setFormError("");
    setEditing(false);
  }

  function updateField(field, value) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setFieldErrors((previous) => {
      if (!previous[field]) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function validateEdit() {
    const errors = {};
    for (const [field, label] of EDIT_FIELDS) {
      if (!String(values[field] || "").trim()) {
        errors[field] = `${label} is required.`;
      }
    }
    if (String(values.title || "").trim().length > 255) {
      errors.title = "Title must be 255 characters or fewer.";
    }
    if (!values.module) {
      errors.module = "Module is required.";
    } else {
      const selectedModule = (bugModules || []).find(
        (module) => String(module.id) === String(values.module),
      );
      if (!selectedModule && String(values.module) !== String(bug.module)) {
        errors.module = "Selected module does not belong to the bug's project.";
      }
    }
    return errors;
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormError("");
    const errors = validateEdit();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const payload = {
      module: Number(values.module),
      title: values.title.trim(),
      description: values.description.trim(),
      steps_to_reproduce: values.steps_to_reproduce.trim(),
      expected_result: values.expected_result.trim(),
      actual_result: values.actual_result.trim(),
      severity: values.severity,
      priority: values.priority,
      environment: values.environment.trim(),
    };

    setSaving(true);
    try {
      const updated = await updateBug(bug.id, payload);
      setBug(updated);
      setEditing(false);
      setFieldErrors({});
      setFlash(`Bug ${updated.bug_id} updated.`);
      setFlashType("success");
    } catch (error) {
      const serverFields = extractFieldErrors(error);
      const mapped = {};
      for (const field of SERVER_FIELDS) {
        if (serverFields[field]) {
          mapped[field] = serverFields[field];
        }
      }
      setFieldErrors(mapped);
      if (serverFields.detail || serverFields.non_field_errors) {
        setFormError(serverFields.detail || serverFields.non_field_errors);
      } else if (Object.keys(mapped).length === 0) {
        setFormError(getErrorMessage(error, "Unable to update bug."));
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="bug-page" aria-labelledby="bug-heading">
        <p className="loading-message" role="status">
          Loading bug&hellip;
        </p>
      </section>
    );
  }

  if (loadError || !bug) {
    return (
      <section className="bug-page" aria-labelledby="bug-heading">
        <span className="eyebrow">Bug</span>
        <h1 id="bug-heading">Bug unavailable</h1>
        <div className="alert alert-error" role="alert">
          <p>{loadError || "Unable to load bug."}</p>
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={loadBug}
          >
            Retry
          </button>
        </div>
        <Link to="/bugs" className="button button-secondary">
          Back to bugs
        </Link>
      </section>
    );
  }

  const canEdit = Boolean(bug.permissions?.can_edit);
  const canUpload = Boolean(bug.permissions?.can_upload_attachments);
  const bugModules = (options?.modules || []).filter(
    (module) => String(module.project) === String(bug.project),
  );
  const limits = options?.attachmentLimits || DEFAULT_LIMITS;
  const severityOptions = options?.severities || [
    { value: "critical", label: "Critical" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
  ];
  const priorityOptions = options?.priorities || [
    { value: "urgent", label: "Urgent" },
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
  ];

  return (
    <section className="bug-page" aria-labelledby="bug-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow">Bug {bug.bug_id}</span>
          <h1 id="bug-heading">{bug.title}</h1>
          <div className="bug-badge-row">
            <SeverityBadge value={bug.severity} label={bug.severity_display} />
            <PriorityBadge value={bug.priority} label={bug.priority_display} />
            <StatusBadge value={bug.status} label={bug.status_display} />
          </div>
        </div>
        <div className="page-header-actions">
          <Link to="/bugs" className="button button-secondary">
            Back to bugs
          </Link>
          {canEdit && !editing && (
            <button
              type="button"
              className="button button-primary"
              onClick={startEditing}
            >
              Edit bug
            </button>
          )}
        </div>
      </div>

      {flash && (
        <div
          className={`alert ${flashType === "warning" ? "alert-warning" : "alert-success"}`}
          role={flashType === "warning" ? "alert" : "status"}
        >
          {flash}
        </div>
      )}

      <section className="panel" aria-labelledby="bug-overview-heading">
        <div className="panel-header">
          <h2 id="bug-overview-heading">Bug overview</h2>
        </div>
        <dl className="detail-grid">
          <div>
            <dt>Bug ID</dt>
            <dd>{bug.bug_id}</dd>
          </div>
          <div>
            <dt>Project</dt>
            <dd>
              <span className="project-key-badge">
                {bug.project_key || bug.project_name}
              </span>{" "}
              {bug.project_name}
            </dd>
          </div>
          <div>
            <dt>Module</dt>
            <dd>{bug.module_name}</dd>
          </div>
          <div>
            <dt>Severity</dt>
            <dd>
              <SeverityBadge value={bug.severity} label={bug.severity_display} />
            </dd>
          </div>
          <div>
            <dt>Priority</dt>
            <dd>
              <PriorityBadge value={bug.priority} label={bug.priority_display} />
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusBadge value={bug.status} label={bug.status_display} />
            </dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>{bug.source_type_display || bug.source_type}</dd>
          </div>
          <div>
            <dt>Reporter</dt>
            <dd>{bug.reporter_username || "Unknown"}</dd>
          </div>
          <div>
            <dt>Assignee</dt>
            <dd>{bug.assignee_username || "Unassigned"}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{formatDateTime(bug.created_at)}</dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>{formatDateTime(bug.updated_at)}</dd>
          </div>
          <div>
            <dt>Attachments</dt>
            <dd>{attachments.length}</dd>
          </div>
        </dl>
      </section>

      {editing && (
        <section className="panel" aria-label="Edit bug">
          <div className="panel-header">
            <h2>Edit bug</h2>
          </div>
          <form className="form-grid" onSubmit={handleSave} noValidate>
            {formError && (
              <div className="alert alert-error form-grid-wide" role="alert">
                {formError}
              </div>
            )}
            <p className="field-hint form-grid-wide">
              Bug ID, project, reporter, assignee, status, and source type
              cannot be changed here.
            </p>

            <div className="form-field">
              <label htmlFor="bug-edit-module">Module</label>
              <select
                id="bug-edit-module"
                name="module"
                value={values.module}
                onChange={(event) => updateField("module", event.target.value)}
                aria-invalid={Boolean(fieldErrors.module)}
                disabled={saving}
              >
                <option value="">Select module</option>
                {bugModules.map((module) => (
                  <option key={module.id} value={String(module.id)}>
                    {module.name}
                  </option>
                ))}
                {bug.module &&
                  !bugModules.some(
                    (module) => String(module.id) === String(bug.module),
                  ) && (
                    <option value={String(bug.module)}>{bug.module_name}</option>
                  )}
              </select>
              {fieldErrors.module && (
                <p className="field-error">{fieldErrors.module}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-edit-severity">Severity</label>
              <select
                id="bug-edit-severity"
                name="severity"
                value={values.severity}
                onChange={(event) => updateField("severity", event.target.value)}
                aria-invalid={Boolean(fieldErrors.severity)}
                disabled={saving}
              >
                {severityOptions.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
              {fieldErrors.severity && (
                <p className="field-error">{fieldErrors.severity}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-edit-priority">Priority</label>
              <select
                id="bug-edit-priority"
                name="priority"
                value={values.priority}
                onChange={(event) => updateField("priority", event.target.value)}
                aria-invalid={Boolean(fieldErrors.priority)}
                disabled={saving}
              >
                {priorityOptions.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
              {fieldErrors.priority && (
                <p className="field-error">{fieldErrors.priority}</p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-edit-title">Title</label>
              <input
                id="bug-edit-title"
                name="title"
                type="text"
                value={values.title}
                onChange={(event) => updateField("title", event.target.value)}
                aria-invalid={Boolean(fieldErrors.title)}
                disabled={saving}
              />
              {fieldErrors.title && (
                <p className="field-error">{fieldErrors.title}</p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-edit-description">Description</label>
              <textarea
                id="bug-edit-description"
                name="description"
                rows={4}
                value={values.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.description)}
                disabled={saving}
              />
              {fieldErrors.description && (
                <p className="field-error">{fieldErrors.description}</p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-edit-steps">Steps to reproduce</label>
              <textarea
                id="bug-edit-steps"
                name="steps_to_reproduce"
                rows={4}
                value={values.steps_to_reproduce}
                onChange={(event) =>
                  updateField("steps_to_reproduce", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.steps_to_reproduce)}
                disabled={saving}
              />
              {fieldErrors.steps_to_reproduce && (
                <p className="field-error">{fieldErrors.steps_to_reproduce}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-edit-expected">Expected result</label>
              <textarea
                id="bug-edit-expected"
                name="expected_result"
                rows={3}
                value={values.expected_result}
                onChange={(event) =>
                  updateField("expected_result", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.expected_result)}
                disabled={saving}
              />
              {fieldErrors.expected_result && (
                <p className="field-error">{fieldErrors.expected_result}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-edit-actual">Actual result</label>
              <textarea
                id="bug-edit-actual"
                name="actual_result"
                rows={3}
                value={values.actual_result}
                onChange={(event) =>
                  updateField("actual_result", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.actual_result)}
                disabled={saving}
              />
              {fieldErrors.actual_result && (
                <p className="field-error">{fieldErrors.actual_result}</p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-edit-environment">Environment</label>
              <textarea
                id="bug-edit-environment"
                name="environment"
                rows={2}
                value={values.environment}
                onChange={(event) =>
                  updateField("environment", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.environment)}
                disabled={saving}
              />
              {fieldErrors.environment && (
                <p className="field-error">{fieldErrors.environment}</p>
              )}
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="button button-primary"
                disabled={saving}
              >
                {saving ? "Saving\u2026" : "Save changes"}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={cancelEditing}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel" aria-labelledby="bug-details-heading">
        <div className="panel-header">
          <h2 id="bug-details-heading">Bug details</h2>
        </div>
        <dl className="bug-detail-list">
          <div>
            <dt>Description</dt>
            <dd>{bug.description}</dd>
          </div>
          <div>
            <dt>Steps to reproduce</dt>
            <dd>{bug.steps_to_reproduce}</dd>
          </div>
          <div>
            <dt>Expected result</dt>
            <dd>{bug.expected_result}</dd>
          </div>
          <div>
            <dt>Actual result</dt>
            <dd>{bug.actual_result}</dd>
          </div>
          <div>
            <dt>Environment</dt>
            <dd>{bug.environment}</dd>
          </div>
        </dl>
      </section>

      <BugAttachmentsPanel
        bugId={bug.id}
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        canUpload={canUpload}
        limits={limits}
      />
    </section>
  );
}
