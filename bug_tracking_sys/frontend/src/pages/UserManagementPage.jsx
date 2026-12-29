import { useCallback, useEffect, useState } from "react";

import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import {
  activateUser,
  createUser,
  deactivateUser,
  listUsers,
  updateUser,
} from "../api/users.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { ROLE_OPTIONS, getRoleLabel } from "../auth/roles.js";

const EMPTY_FORM = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  role: "tester",
  password: "",
};

function UserForm({ mode, user, onCancel, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(() => {
    if (!isEdit || !user) {
      return { ...EMPTY_FORM };
    }
    return {
      username: user.username || "",
      email: user.email || "",
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      role: user.role || "tester",
      password: "",
    };
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const heading = isEdit ? `Edit user: ${user?.username}` : "Create user";

  function updateField(field, value) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    const username = values.username.trim();
    const email = values.email.trim();

    if (!username) {
      nextErrors.username = "Username is required.";
    }
    if (!email) {
      nextErrors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!values.role) {
      nextErrors.role = "Role is required.";
    }
    if (!isEdit && !values.password) {
      nextErrors.password = "Password is required.";
    }

    setFieldErrors(nextErrors);
    setFormError("");
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const payload = {
      username,
      email,
      first_name: values.first_name.trim(),
      last_name: values.last_name.trim(),
      role: values.role,
    };
    if (values.password) {
      payload.password = values.password;
    }

    setSaving(true);
    try {
      const saved = isEdit
        ? await updateUser(user.id, payload)
        : await createUser(payload);
      onSaved(saved, mode);
    } catch (error) {
      const serverFields = extractFieldErrors(error);
      const mapped = {};
      for (const field of ["username", "email", "first_name", "last_name", "role", "password"]) {
        if (serverFields[field]) {
          mapped[field] = serverFields[field];
        }
      }
      setFieldErrors(mapped);
      if (serverFields.detail || serverFields.non_field_errors) {
        setFormError(serverFields.detail || serverFields.non_field_errors);
      } else if (Object.keys(mapped).length === 0) {
        setFormError(getErrorMessage(error, "Unable to save user."));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel user-form-panel" aria-labelledby="user-form-heading">
      <div className="panel-header">
        <h2 id="user-form-heading">{heading}</h2>
      </div>

      {formError && (
        <div className="alert alert-error" role="alert">
          {formError}
        </div>
      )}

      <form className="form-grid" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="user-username">Username</label>
          <input
            id="user-username"
            name="username"
            type="text"
            autoComplete="off"
            value={values.username}
            onChange={(event) => updateField("username", event.target.value)}
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={fieldErrors.username ? "user-username-error" : undefined}
            disabled={saving}
          />
          {fieldErrors.username && (
            <p id="user-username-error" className="field-error">
              {fieldErrors.username}
            </p>
          )}
        </div>

        <div className="form-field">
          <label htmlFor="user-email">Email</label>
          <input
            id="user-email"
            name="email"
            type="email"
            autoComplete="off"
            value={values.email}
            onChange={(event) => updateField("email", event.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "user-email-error" : undefined}
            disabled={saving}
          />
          {fieldErrors.email && (
            <p id="user-email-error" className="field-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="form-field">
          <label htmlFor="user-first-name">First name</label>
          <input
            id="user-first-name"
            name="first_name"
            type="text"
            autoComplete="off"
            value={values.first_name}
            onChange={(event) => updateField("first_name", event.target.value)}
            disabled={saving}
          />
        </div>

        <div className="form-field">
          <label htmlFor="user-last-name">Last name</label>
          <input
            id="user-last-name"
            name="last_name"
            type="text"
            autoComplete="off"
            value={values.last_name}
            onChange={(event) => updateField("last_name", event.target.value)}
            disabled={saving}
          />
        </div>

        <div className="form-field">
          <label htmlFor="user-role">Role</label>
          <select
            id="user-role"
            name="role"
            value={values.role}
            onChange={(event) => updateField("role", event.target.value)}
            aria-invalid={Boolean(fieldErrors.role)}
            aria-describedby={fieldErrors.role ? "user-role-error" : undefined}
            disabled={saving}
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {fieldErrors.role && (
            <p id="user-role-error" className="field-error">
              {fieldErrors.role}
            </p>
          )}
        </div>

        <div className="form-field">
          <label htmlFor="user-password">Password</label>
          <input
            id="user-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => updateField("password", event.target.value)}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? "user-password-error" : "user-password-hint"}
            disabled={saving}
          />
          <p id="user-password-hint" className="field-hint">
            {isEdit
              ? "Leave blank to keep the current password."
              : "Use a strong password that passes Django's password validators."}
          </p>
          {fieldErrors.password && (
            <p id="user-password-error" className="field-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <div className="form-actions">
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? "Saving\u2026" : isEdit ? "Save changes" : "Create user"}
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionUserId, setActionUserId] = useState(null);
  const [formMode, setFormMode] = useState(null);
  const [editingUser, setEditingUser] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await listUsers();
      setUsers(list);
    } catch (error) {
      setLoadError(getErrorMessage(error, "Unable to load users."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function openCreateForm() {
    setSuccessMessage("");
    setActionError("");
    setEditingUser(null);
    setFormMode("create");
  }

  function openEditForm(user) {
    setSuccessMessage("");
    setActionError("");
    setEditingUser(user);
    setFormMode("edit");
  }

  function closeForm() {
    setFormMode(null);
    setEditingUser(null);
  }

  function handleSaved(savedUser, mode) {
    if (mode === "create") {
      setUsers((previous) =>
        [...previous, savedUser].sort((a, b) => a.id - b.id),
      );
      setSuccessMessage(`User ${savedUser.username} created.`);
    } else {
      setUsers((previous) =>
        previous.map((item) => (item.id === savedUser.id ? savedUser : item)),
      );
      setSuccessMessage(`User ${savedUser.username} updated.`);
    }
    closeForm();
  }

  async function handleToggleActive(target) {
    setActionUserId(target.id);
    setActionError("");
    setSuccessMessage("");
    try {
      const updated = target.is_active
        ? await deactivateUser(target.id)
        : await activateUser(target.id);
      setUsers((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
      setSuccessMessage(
        `User ${updated.username} ${updated.is_active ? "activated" : "deactivated"}.`,
      );
    } catch (error) {
      const fields = extractFieldErrors(error);
      setActionError(
        fields.detail ||
          fields.non_field_errors ||
          getErrorMessage(error, "Unable to update account status."),
      );
    } finally {
      setActionUserId(null);
    }
  }

  return (
    <section className="admin-page" aria-labelledby="user-management-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow">Administration</span>
          <h1 id="user-management-heading">User Management</h1>
          <p className="page-lead">
            Create accounts, assign roles, and activate or deactivate access. Only
            Administrators can manage user accounts.
          </p>
        </div>
        <button type="button" className="button button-primary" onClick={openCreateForm}>
          Create user
        </button>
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

      {formMode && (
        <UserForm
          key={formMode === "edit" ? `edit-${editingUser?.id}` : "create"}
          mode={formMode}
          user={editingUser}
          onCancel={closeForm}
          onSaved={handleSaved}
        />
      )}

      <section className="panel" aria-labelledby="user-list-heading">
        <div className="panel-header">
          <h2 id="user-list-heading">User accounts</h2>
          {!loading && !loadError && (
            <span className="panel-count">{users.length} total</span>
          )}
        </div>

        {loading && (
          <p className="loading-message" role="status">
            Loading users&hellip;
          </p>
        )}

        {!loading && loadError && (
          <div className="alert alert-error" role="alert">
            <p>{loadError}</p>
            <button type="button" className="button button-secondary button-small" onClick={loadUsers}>
              Retry
            </button>
          </div>
        )}

        {!loading && !loadError && users.length === 0 && (
          <p className="empty-state">No user accounts found.</p>
        )}

        {!loading && !loadError && users.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Email</th>
                  <th scope="col">Name</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((account) => {
                  const isSelf = account.id === currentUser?.id;
                  const isBusy = actionUserId === account.id;
                  const fullName = [account.first_name, account.last_name]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <tr key={account.id}>
                      <td>
                        <span className="username-cell">{account.username}</span>
                        {isSelf && <span className="you-tag">You</span>}
                      </td>
                      <td>{account.email}</td>
                      <td>{fullName || "\u2014"}</td>
                      <td>
                        <span className={`role-badge role-badge-${account.role}`}>
                          {account.role_display || getRoleLabel(account.role)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${
                            account.is_active ? "status-pill-active" : "status-pill-inactive"
                          }`}
                        >
                          {account.is_active ? "Active" : "Deactivated"}
                        </span>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            onClick={() => openEditForm(account)}
                            aria-label={`Edit ${account.username}`}
                          >
                            Edit
                          </button>
                          {account.is_active ? (
                            <button
                              type="button"
                              className="button button-danger button-small"
                              onClick={() => handleToggleActive(account)}
                              disabled={isBusy || isSelf}
                              title={
                                isSelf
                                  ? "Administrators cannot deactivate their own account."
                                  : undefined
                              }
                              aria-label={`Deactivate ${account.username}`}
                            >
                              {isBusy ? "Working\u2026" : "Deactivate"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="button button-secondary button-small"
                              onClick={() => handleToggleActive(account)}
                              disabled={isBusy}
                              aria-label={`Activate ${account.username}`}
                            >
                              {isBusy ? "Working\u2026" : "Activate"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
