import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  checkDuplicateBugs,
  createBug,
  getBugFilterOptions,
  uploadBugAttachments,
} from "../api/bugs.js";
import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import {
  PriorityBadge,
  SeverityBadge,
  StatusBadge,
} from "../components/BugBadges.jsx";
import { formatFileSize } from "../utils/format.js";

const EMPTY_FORM = {
  project: "",
  module: "",
  title: "",
  description: "",
  steps_to_reproduce: "",
  expected_result: "",
  actual_result: "",
  environment: "",
  severity: "medium",
  priority: "medium",
};

const TEXT_FIELDS = [
  ["title", "Title"],
  ["description", "Description"],
  ["steps_to_reproduce", "Steps to reproduce"],
  ["expected_result", "Expected result"],
  ["actual_result", "Actual result"],
  ["environment", "Environment"],
];

const SERVER_FIELDS = [
  "project",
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

const DUPLICATE_RESET_FIELDS = new Set([
  "project",
  "module",
  "title",
  "description",
  "steps_to_reproduce",
]);

export default function BugFormPage() {
  const navigate = useNavigate();

  const [options, setOptions] = useState(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");

  const [values, setValues] = useState({ ...EMPTY_FORM });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [filesError, setFilesError] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [dupLoading, setDupLoading] = useState(false);
  const [dupError, setDupError] = useState("");
  const [dupChecked, setDupChecked] = useState(false);
  const [dupSuggestions, setDupSuggestions] = useState([]);
  const dupRequestRef = useRef(0);
  const fileInputRef = useRef(null);

  const loadOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError("");
    try {
      setOptions(await getBugFilterOptions());
    } catch (error) {
      setOptionsError(getErrorMessage(error, "Unable to load form options."));
    } finally {
      setOptionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const limits = options?.attachmentLimits || DEFAULT_LIMITS;
  const visibleModules = (options?.modules || []).filter(
    (module) => String(module.project) === String(values.project),
  );

  function clearDuplicateState() {
    dupRequestRef.current += 1;
    setDupLoading(false);
    setDupError("");
    setDupChecked(false);
    setDupSuggestions([]);
  }

  function updateField(field, value) {
    setValues((previous) => {
      if (field === "project") {
        return { ...previous, project: value, module: "" };
      }
      return { ...previous, [field]: value };
    });
    setFieldErrors((previous) => {
      if (!previous[field]) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
    if (DUPLICATE_RESET_FIELDS.has(field)) {
      clearDuplicateState();
    }
  }

  function handleFileChange(event) {
    setSelectedFiles(Array.from(event.target.files || []));
    setFilesError("");
  }

  function validateForm() {
    const errors = {};
    if (!String(values.project || "").trim()) {
      errors.project = "Project is required.";
    }
    if (!String(values.module || "").trim()) {
      errors.module = "Module is required.";
    }
    for (const [field, label] of TEXT_FIELDS) {
      if (!String(values[field] || "").trim()) {
        errors[field] = `${label} is required.`;
      }
    }
    if (String(values.title || "").trim().length > 255) {
      errors.title = "Title must be 255 characters or fewer.";
    }
    if (!values.severity) {
      errors.severity = "Severity is required.";
    }
    if (!values.priority) {
      errors.priority = "Priority is required.";
    }
    if (values.project && values.module) {
      const selectedModule = (options?.modules || []).find(
        (module) => String(module.id) === String(values.module),
      );
      if (selectedModule && String(selectedModule.project) !== String(values.project)) {
        errors.module = "Selected module does not belong to the selected project.";
      }
    }
    return errors;
  }

  function validateSelectedFiles(files) {
    if (!files || files.length === 0) {
      return [];
    }
    const errors = [];
    const allowed = limits.allowedExtensions || [];
    const allowedLabel = allowed.map((ext) => `.${ext}`).join(", ");
    if (files.length > limits.maxFilesPerBug) {
      errors.push(
        `A bug can have at most ${limits.maxFilesPerBug} attachments.`,
      );
    }
    for (const file of files) {
      const name = file?.name || "file";
      const dotIndex = name.lastIndexOf(".");
      const extension =
        dotIndex > 0 ? name.slice(dotIndex + 1).toLowerCase() : "";
      if (!extension || !allowed.includes(extension)) {
        errors.push(
          `${name}: Unsupported file type. Allowed types: ${allowedLabel || "none"}.`,
        );
        continue;
      }
      if (file.size === 0) {
        errors.push(`${name}: File is empty.`);
        continue;
      }
      if (file.size > limits.maxSizeBytes) {
        errors.push(
          `${name}: File exceeds the maximum allowed size of ${formatFileSize(limits.maxSizeBytes)}.`,
        );
      }
    }
    return errors;
  }

  async function handleCheckDuplicates() {
    setDupError("");
    setDupChecked(false);
    if (!values.project || !values.title.trim()) {
      setDupError(
        "Select a project and enter a title before checking for duplicates.",
      );
      return;
    }

    const requestId = dupRequestRef.current + 1;
    dupRequestRef.current = requestId;
    setDupLoading(true);
    try {
      const result = await checkDuplicateBugs({
        project: Number(values.project),
        module: values.module ? Number(values.module) : null,
        title: values.title.trim(),
        description: values.description.trim(),
        steps_to_reproduce: values.steps_to_reproduce.trim(),
      });
      if (requestId !== dupRequestRef.current) {
        return;
      }
      setDupSuggestions(result.suggestions);
      setDupChecked(true);
    } catch (error) {
      if (requestId !== dupRequestRef.current) {
        return;
      }
      setDupError(getErrorMessage(error, "Unable to check for duplicate bugs."));
    } finally {
      if (requestId === dupRequestRef.current) {
        setDupLoading(false);
      }
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFilesError("");

    const errors = validateForm();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const fileErrors = validateSelectedFiles(selectedFiles);
    if (fileErrors.length > 0) {
      setFilesError(fileErrors.join(" "));
      return;
    }

    const payload = {
      project: Number(values.project),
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

    setSubmitting(true);
    try {
      const created = await createBug(payload);
      if (selectedFiles.length > 0) {
        try {
          const uploaded = await uploadBugAttachments(created.id, selectedFiles);
          navigate(`/bugs/${created.id}`, {
            replace: true,
            state: {
              flash: `Bug ${created.bug_id} reported with ${uploaded.length} attachment${uploaded.length === 1 ? "" : "s"}.`,
            },
          });
          return;
        } catch (attachmentError) {
          const attachmentFields = extractFieldErrors(attachmentError);
          const reason =
            attachmentFields.files ||
            attachmentFields.detail ||
            attachmentFields.non_field_errors ||
            getErrorMessage(attachmentError, "upload failed");
          navigate(`/bugs/${created.id}`, {
            replace: true,
            state: {
              flash: `Bug ${created.bug_id} was reported, but attachments could not be uploaded: ${reason}`,
              flashType: "warning",
            },
          });
          return;
        }
      }
      navigate(`/bugs/${created.id}`, {
        replace: true,
        state: { flash: `Bug ${created.bug_id} reported.` },
      });
    } catch (error) {
      const serverFields = extractFieldErrors(error);
      const mapped = {};
      for (const field of SERVER_FIELDS) {
        if (serverFields[field]) {
          mapped[field] = serverFields[field];
        }
      }
      setFieldErrors(mapped);
      if (serverFields.files) {
        setFilesError(serverFields.files);
      }
      if (serverFields.detail || serverFields.non_field_errors) {
        setFormError(serverFields.detail || serverFields.non_field_errors);
      } else if (Object.keys(mapped).length === 0 && !serverFields.files) {
        setFormError(getErrorMessage(error, "Unable to report bug."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bug-form-page" aria-labelledby="report-bug-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow">Bugs</span>
          <h1 id="report-bug-heading">Report a bug</h1>
          <p className="page-lead">
            Describe the defect, how to reproduce it, and what you expected to
            happen. The reporter and initial New status are recorded
            automatically.
          </p>
        </div>
        <Link to="/bugs" className="button button-secondary">
          Back to bugs
        </Link>
      </div>

      <section className="panel bug-form-panel" aria-label="Bug report form">
        {optionsLoading && (
          <p className="loading-message" role="status">
            Loading form options&hellip;
          </p>
        )}

        {!optionsLoading && optionsError && (
          <div className="alert alert-error" role="alert">
            <p>{optionsError}</p>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={loadOptions}
            >
              Retry
            </button>
          </div>
        )}

        {!optionsLoading && !optionsError && (
          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            {formError && (
              <div className="alert alert-error form-grid-wide" role="alert">
                {formError}
              </div>
            )}

            <div className="form-field">
              <label htmlFor="bug-project">Project</label>
              <select
                id="bug-project"
                name="project"
                value={values.project}
                onChange={(event) => updateField("project", event.target.value)}
                aria-invalid={Boolean(fieldErrors.project)}
                aria-describedby={
                  fieldErrors.project ? "bug-project-error" : undefined
                }
                disabled={submitting}
              >
                <option value="">Select project</option>
                {(options?.projects || []).map((project) => (
                  <option key={project.id} value={String(project.id)}>
                    {project.name} ({project.project_key})
                  </option>
                ))}
              </select>
              {fieldErrors.project && (
                <p id="bug-project-error" className="field-error">
                  {fieldErrors.project}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-module">Module</label>
              <select
                id="bug-module"
                name="module"
                value={values.module}
                onChange={(event) => updateField("module", event.target.value)}
                aria-invalid={Boolean(fieldErrors.module)}
                aria-describedby={
                  fieldErrors.module ? "bug-module-error" : undefined
                }
                disabled={!values.project || submitting}
              >
                <option value="">
                  {values.project ? "Select module" : "Select a project first"}
                </option>
                {visibleModules.map((module) => (
                  <option key={module.id} value={String(module.id)}>
                    {module.name}
                  </option>
                ))}
              </select>
              {fieldErrors.module && (
                <p id="bug-module-error" className="field-error">
                  {fieldErrors.module}
                </p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-title">Title</label>
              <input
                id="bug-title"
                name="title"
                type="text"
                value={values.title}
                onChange={(event) => updateField("title", event.target.value)}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "bug-title-error" : undefined}
                disabled={submitting}
              />
              {fieldErrors.title && (
                <p id="bug-title-error" className="field-error">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-description">Description</label>
              <textarea
                id="bug-description"
                name="description"
                rows={4}
                value={values.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={
                  fieldErrors.description ? "bug-description-error" : undefined
                }
                disabled={submitting}
              />
              {fieldErrors.description && (
                <p id="bug-description-error" className="field-error">
                  {fieldErrors.description}
                </p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-steps">Steps to reproduce</label>
              <textarea
                id="bug-steps"
                name="steps_to_reproduce"
                rows={4}
                value={values.steps_to_reproduce}
                onChange={(event) =>
                  updateField("steps_to_reproduce", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.steps_to_reproduce)}
                aria-describedby={
                  fieldErrors.steps_to_reproduce
                    ? "bug-steps-error"
                    : undefined
                }
                disabled={submitting}
              />
              {fieldErrors.steps_to_reproduce && (
                <p id="bug-steps-error" className="field-error">
                  {fieldErrors.steps_to_reproduce}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-expected-result">Expected result</label>
              <textarea
                id="bug-expected-result"
                name="expected_result"
                rows={3}
                value={values.expected_result}
                onChange={(event) =>
                  updateField("expected_result", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.expected_result)}
                aria-describedby={
                  fieldErrors.expected_result
                    ? "bug-expected-result-error"
                    : undefined
                }
                disabled={submitting}
              />
              {fieldErrors.expected_result && (
                <p id="bug-expected-result-error" className="field-error">
                  {fieldErrors.expected_result}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-actual-result">Actual result</label>
              <textarea
                id="bug-actual-result"
                name="actual_result"
                rows={3}
                value={values.actual_result}
                onChange={(event) =>
                  updateField("actual_result", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.actual_result)}
                aria-describedby={
                  fieldErrors.actual_result
                    ? "bug-actual-result-error"
                    : undefined
                }
                disabled={submitting}
              />
              {fieldErrors.actual_result && (
                <p id="bug-actual-result-error" className="field-error">
                  {fieldErrors.actual_result}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-severity">Severity</label>
              <select
                id="bug-severity"
                name="severity"
                value={values.severity}
                onChange={(event) => updateField("severity", event.target.value)}
                aria-invalid={Boolean(fieldErrors.severity)}
                aria-describedby={
                  fieldErrors.severity ? "bug-severity-error" : undefined
                }
                disabled={submitting}
              >
                {(options?.severities || [
                  { value: "critical", label: "Critical" },
                  { value: "high", label: "High" },
                  { value: "medium", label: "Medium" },
                  { value: "low", label: "Low" },
                ]).map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
              {fieldErrors.severity && (
                <p id="bug-severity-error" className="field-error">
                  {fieldErrors.severity}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="bug-priority">Priority</label>
              <select
                id="bug-priority"
                name="priority"
                value={values.priority}
                onChange={(event) => updateField("priority", event.target.value)}
                aria-invalid={Boolean(fieldErrors.priority)}
                aria-describedby={
                  fieldErrors.priority ? "bug-priority-error" : undefined
                }
                disabled={submitting}
              >
                {(options?.priorities || [
                  { value: "urgent", label: "Urgent" },
                  { value: "high", label: "High" },
                  { value: "medium", label: "Medium" },
                  { value: "low", label: "Low" },
                ]).map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
              {fieldErrors.priority && (
                <p id="bug-priority-error" className="field-error">
                  {fieldErrors.priority}
                </p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-environment">Environment</label>
              <textarea
                id="bug-environment"
                name="environment"
                rows={2}
                value={values.environment}
                onChange={(event) =>
                  updateField("environment", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.environment)}
                aria-describedby={
                  fieldErrors.environment ? "bug-environment-error" : undefined
                }
                disabled={submitting}
              />
              {fieldErrors.environment && (
                <p id="bug-environment-error" className="field-error">
                  {fieldErrors.environment}
                </p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="bug-attachments">Attachments (optional)</label>
              <input
                id="bug-attachments"
                ref={fileInputRef}
                name="files"
                type="file"
                multiple
                accept={(limits.allowedExtensions || []).map((ext) => `.${ext}`).join(",")}
                onChange={handleFileChange}
                aria-invalid={Boolean(filesError)}
                aria-describedby={
                  filesError ? "bug-attachments-error" : "bug-attachments-hint"
                }
                disabled={submitting}
              />
              <p id="bug-attachments-hint" className="field-hint">
                Allowed types:{" "}
                {(limits.allowedExtensions || []).map((ext) => `.${ext.toUpperCase()}`).join(", ")}.
                Max {formatFileSize(limits.maxSizeBytes)} per file, up to{" "}
                {limits.maxFilesPerBug} files. Uploads are validated by the
                backend before being stored securely.
              </p>
              {selectedFiles.length > 0 && (
                <ul className="selected-file-list" aria-label="Selected files">
                  {selectedFiles.map((file) => (
                    <li key={`${file.name}-${file.size}-${file.lastModified}`}>
                      {file.name} ({formatFileSize(file.size)})
                    </li>
                  ))}
                </ul>
              )}
              {filesError && (
                <p id="bug-attachments-error" className="field-error">
                  {filesError}
                </p>
              )}
            </div>

            <section
              className="duplicate-panel form-field-wide"
              aria-labelledby="duplicate-heading"
            >
              <div className="duplicate-header">
                <div>
                  <h2 id="duplicate-heading">Check for possible duplicates</h2>
                  <p className="field-hint">
                    Suggestions are advisory only. You can still submit this
                    report even when similar bugs are found.
                  </p>
                </div>
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={handleCheckDuplicates}
                  disabled={dupLoading || submitting}
                >
                  {dupLoading ? "Checking\u2026" : "Check for duplicates"}
                </button>
              </div>

              {dupError && (
                <div className="alert alert-error" role="alert">
                  {dupError}
                </div>
              )}

              {dupChecked && dupSuggestions.length === 0 && (
                <div className="alert alert-success" role="status">
                  No possible duplicate bugs were found.
                </div>
              )}

              {dupSuggestions.length > 0 && (
                <>
                  <div className="alert alert-warning" role="status">
                    Possible duplicates found ({dupSuggestions.length}). These
                    are suggestions only and do not block your submission.
                  </div>
                  <ul className="duplicate-list" aria-label="Possible duplicate bugs">
                    {dupSuggestions.map((suggestion) => (
                      <li key={suggestion.id} className="duplicate-item">
                        <div className="duplicate-title-row">
                          <Link
                            to={`/bugs/${suggestion.id}`}
                            className="bug-id-link"
                          >
                            {suggestion.bug_id}
                          </Link>
                          <Link
                            to={`/bugs/${suggestion.id}`}
                            className="bug-title-link"
                          >
                            {suggestion.title}
                          </Link>
                        </div>
                        <div className="duplicate-meta">
                          <StatusBadge
                            value={suggestion.status}
                            label={suggestion.status_display}
                          />
                          <SeverityBadge
                            value={suggestion.severity}
                            label={suggestion.severity_display}
                          />
                          <PriorityBadge
                            value={suggestion.priority}
                            label={suggestion.priority_display}
                          />
                          <span className="similarity-score">
                            {Math.round((suggestion.similarity_score || 0) * 100)}%
                            similar
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <div className="form-actions">
              <button
                type="submit"
                className="button button-primary"
                disabled={submitting}
              >
                {submitting ? "Submitting\u2026" : "Submit bug report"}
              </button>
              <Link to="/bugs" className="button button-secondary">
                Cancel
              </Link>
            </div>
          </form>
        )}
      </section>
    </section>
  );
}
