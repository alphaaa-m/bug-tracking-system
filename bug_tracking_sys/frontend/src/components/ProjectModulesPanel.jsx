import { useState } from "react";

import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import {
  createProjectModule,
  deleteProjectModule,
  updateProjectModule,
} from "../api/projects.js";
import ConfirmDialog from "./ConfirmDialog.jsx";

const EMPTY_MODULE_FORM = { name: "", description: "" };

export default function ProjectModulesPanel({
  projectId,
  modules,
  onModulesChange,
  isAdmin = false,
}) {
  const [formMode, setFormMode] = useState(null);
  const [editingModule, setEditingModule] = useState(null);
  const [values, setValues] = useState({ ...EMPTY_MODULE_FORM });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [moduleToDelete, setModuleToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  function openCreateForm() {
    setSuccessMessage("");
    setActionError("");
    setEditingModule(null);
    setValues({ ...EMPTY_MODULE_FORM });
    setFieldErrors({});
    setFormError("");
    setFormMode("create");
  }

  function openEditForm(module) {
    setSuccessMessage("");
    setActionError("");
    setEditingModule(module);
    setValues({
      name: module.name || "",
      description: module.description || "",
    });
    setFieldErrors({});
    setFormError("");
    setFormMode("edit");
  }

  function closeForm() {
    setFormMode(null);
    setEditingModule(null);
    setValues({ ...EMPTY_MODULE_FORM });
    setFieldErrors({});
    setFormError("");
  }

  function updateField(field, value) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const nextErrors = {};
    const name = values.name.trim();
    if (!name) {
      nextErrors.name = "Module name is required.";
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const payload = {
      name,
      description: values.description.trim(),
    };

    setSaving(true);
    try {
      const saved =
        formMode === "edit"
          ? await updateProjectModule(projectId, editingModule.id, payload)
          : await createProjectModule(projectId, payload);

      if (formMode === "edit") {
        onModulesChange(
          modules.map((module) => (module.id === saved.id ? saved : module)),
        );
        setSuccessMessage(`Module ${saved.name} updated.`);
      } else {
        onModulesChange([...modules, saved]);
        setSuccessMessage(`Module ${saved.name} created.`);
      }
      closeForm();
    } catch (error) {
      const serverFields = extractFieldErrors(error);
      const mapped = {};
      if (serverFields.name) {
        mapped.name = serverFields.name;
      }
      if (serverFields.description) {
        mapped.description = serverFields.description;
      }
      setFieldErrors(mapped);
      if (serverFields.detail || serverFields.non_field_errors) {
        setFormError(serverFields.detail || serverFields.non_field_errors);
      } else if (Object.keys(mapped).length === 0) {
        setFormError(getErrorMessage(error, "Unable to save module."));
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteModule() {
    if (!moduleToDelete) {
      return;
    }
    const moduleName = moduleToDelete.name;
    setDeleting(true);
    setActionError("");
    setSuccessMessage("");
    try {
      await deleteProjectModule(projectId, moduleToDelete.id);
      onModulesChange(
        modules.filter((module) => module.id !== moduleToDelete.id),
      );
      setSuccessMessage(`Module ${moduleName} deleted.`);
      setModuleToDelete(null);
    } catch (error) {
      const fields = extractFieldErrors(error);
      setActionError(
        fields.detail ||
          fields.non_field_errors ||
          getErrorMessage(error, "Unable to delete module."),
      );
      setModuleToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="project-modules-heading">
      <div className="panel-header">
        <h2 id="project-modules-heading">Project modules</h2>
        <div className="panel-header-actions">
          <span className="panel-count">{modules.length} total</span>
          {isAdmin && !formMode && (
            <button
              type="button"
              className="button button-primary button-small"
              onClick={openCreateForm}
            >
              Add module
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <div className="alert alert-success" role="status">
          {successMessage}
        </div>
      )}
      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}

      {isAdmin && formMode && (
        <section
          className="module-form-panel"
          aria-labelledby="module-form-heading"
        >
          <h3 id="module-form-heading">
            {formMode === "edit"
              ? `Edit module: ${editingModule?.name}`
              : "Create module"}
          </h3>

          {formError && (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          )}

          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="module-name">Module name</label>
              <input
                id="module-name"
                name="name"
                type="text"
                value={values.name}
                onChange={(event) => updateField("name", event.target.value)}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "module-name-error" : undefined}
                disabled={saving}
              />
              {fieldErrors.name && (
                <p id="module-name-error" className="field-error">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="module-description">Description</label>
              <textarea
                id="module-description"
                name="description"
                rows={3}
                value={values.description}
                onChange={(event) => updateField("description", event.target.value)}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={
                  fieldErrors.description ? "module-description-error" : undefined
                }
                disabled={saving}
              />
              {fieldErrors.description && (
                <p id="module-description-error" className="field-error">
                  {fieldErrors.description}
                </p>
              )}
            </div>

            <div className="form-actions">
              <button type="submit" className="button button-primary" disabled={saving}>
                {saving
                  ? "Saving\u2026"
                  : formMode === "edit"
                    ? "Save changes"
                    : "Create module"}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {modules.length === 0 ? (
        <p className="empty-state">
          No modules have been added to this project yet.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Module</th>
                <th scope="col">Description</th>
                <th scope="col">Created by</th>
                {isAdmin && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {modules.map((module) => (
                <tr key={module.id}>
                  <td>
                    <span className="username-cell">{module.name}</span>
                  </td>
                  <td>{module.description || "\u2014"}</td>
                  <td>{module.created_by_username || "\u2014"}</td>
                  {isAdmin && (
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          onClick={() => openEditForm(module)}
                          aria-label={`Edit module ${module.name}`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="button button-danger button-small"
                          onClick={() => setModuleToDelete(module)}
                          aria-label={`Delete module ${module.name}`}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {moduleToDelete && (
        <ConfirmDialog
          title="Delete module"
          message={`Delete module "${moduleToDelete.name}"? This action cannot be undone.`}
          confirmLabel="Delete module"
          busy={deleting}
          onConfirm={confirmDeleteModule}
          onCancel={() => setModuleToDelete(null)}
        />
      )}
    </section>
  );
}
