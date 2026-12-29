import { useState } from "react";

import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import { addProjectMember, removeProjectMember } from "../api/projects.js";
import {
  PROJECT_ROLE_OPTIONS,
  getProjectRoleLabel,
  getRoleLabel,
} from "../auth/roles.js";
import ConfirmDialog from "./ConfirmDialog.jsx";

export default function ProjectMembersPanel({
  projectId,
  members,
  onMembersChange,
  activeUsers = [],
  isAdmin = false,
}) {
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState("member");
  const [adding, setAdding] = useState(false);
  const [addFieldErrors, setAddFieldErrors] = useState({});
  const [addError, setAddError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  const memberUserIds = new Set(members.map((member) => member.user_id));
  const availableUsers = isAdmin
    ? activeUsers.filter((account) => !memberUserIds.has(account.id))
    : [];

  async function handleAddMember(event) {
    event.preventDefault();
    setSuccessMessage("");
    setActionError("");
    setAddError("");

    const nextErrors = {};
    if (!selectedUserId) {
      nextErrors.user = "Select a user to add.";
    }
    setAddFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setAdding(true);
    try {
      const saved = await addProjectMember(projectId, {
        user: Number(selectedUserId),
        project_role: selectedRole,
      });
      onMembersChange([...members, saved]);
      setSuccessMessage(`Member ${saved.user?.username || "user"} added.`);
      setSelectedUserId("");
      setSelectedRole("member");
      setAddFieldErrors({});
    } catch (error) {
      const serverFields = extractFieldErrors(error);
      const mapped = {};
      if (serverFields.user) {
        mapped.user = serverFields.user;
      }
      if (serverFields.project_role) {
        mapped.project_role = serverFields.project_role;
      }
      setAddFieldErrors(mapped);
      if (serverFields.detail || serverFields.non_field_errors) {
        setAddError(serverFields.detail || serverFields.non_field_errors);
      } else if (Object.keys(mapped).length === 0) {
        setAddError(getErrorMessage(error, "Unable to add project member."));
      }
    } finally {
      setAdding(false);
    }
  }

  async function confirmRemoveMember() {
    if (!memberToRemove) {
      return;
    }
    const username = memberToRemove.user?.username || "member";
    setRemoving(true);
    setActionError("");
    setSuccessMessage("");
    try {
      await removeProjectMember(projectId, memberToRemove.user_id);
      onMembersChange(
        members.filter((member) => member.user_id !== memberToRemove.user_id),
      );
      setSuccessMessage(`Member ${username} removed.`);
      setMemberToRemove(null);
    } catch (error) {
      const fields = extractFieldErrors(error);
      setActionError(
        fields.detail ||
          fields.non_field_errors ||
          getErrorMessage(error, "Unable to remove project member."),
      );
      setMemberToRemove(null);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="project-members-heading">
      <div className="panel-header">
        <h2 id="project-members-heading">Project members</h2>
        <span className="panel-count">{members.length} total</span>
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

      {isAdmin && (
        <form
          className="inline-form"
          onSubmit={handleAddMember}
          noValidate
          aria-label="Add project member"
        >
          {addError && (
            <div className="alert alert-error inline-form-alert" role="alert">
              {addError}
            </div>
          )}
          <div className="form-field">
            <label htmlFor="member-user">User</label>
            <select
              id="member-user"
              name="user"
              value={selectedUserId}
              onChange={(event) => setSelectedUserId(event.target.value)}
              aria-invalid={Boolean(addFieldErrors.user)}
              aria-describedby={addFieldErrors.user ? "member-user-error" : undefined}
              disabled={adding || availableUsers.length === 0}
            >
              <option value="">Select a user</option>
              {availableUsers.map((account) => {
                const fullName = [account.first_name, account.last_name]
                  .filter(Boolean)
                  .join(" ");
                const label = fullName
                  ? `${fullName} (${account.username})`
                  : account.username;
                return (
                  <option key={account.id} value={account.id}>
                    {label} &middot; {getRoleLabel(account.role)}
                  </option>
                );
              })}
            </select>
            {availableUsers.length === 0 && (
              <p className="field-hint">
                {activeUsers.length === 0
                  ? "No active user accounts are available. Create users in User Management first."
                  : "All active users are already members of this project."}
              </p>
            )}
            {addFieldErrors.user && (
              <p id="member-user-error" className="field-error">
                {addFieldErrors.user}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="member-role">Project role</label>
            <select
              id="member-role"
              name="project_role"
              value={selectedRole}
              onChange={(event) => setSelectedRole(event.target.value)}
              aria-invalid={Boolean(addFieldErrors.project_role)}
              aria-describedby={addFieldErrors.project_role ? "member-role-error" : undefined}
              disabled={adding || availableUsers.length === 0}
            >
              {PROJECT_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {addFieldErrors.project_role && (
              <p id="member-role-error" className="field-error">
                {addFieldErrors.project_role}
              </p>
            )}
          </div>

          <div className="form-field form-field-action">
            <button
              type="submit"
              className="button button-primary"
              disabled={adding || availableUsers.length === 0}
            >
              {adding ? "Adding\u2026" : "Add member"}
            </button>
          </div>
        </form>
      )}

      {members.length === 0 ? (
        <p className="empty-state">No members have been added to this project yet.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Email</th>
                <th scope="col">System role</th>
                <th scope="col">Project responsibility</th>
                <th scope="col">Added by</th>
                {isAdmin && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const username = member.user?.username || `User #${member.user_id}`;
                const fullName = [member.user?.first_name, member.user?.last_name]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <tr key={member.id}>
                    <td>
                      <span className="username-cell">{username}</span>
                      {fullName && <span className="cell-subtext">{fullName}</span>}
                    </td>
                    <td>{member.user?.email || "\u2014"}</td>
                    <td>
                      {member.user?.role ? (
                        <span className={`role-badge role-badge-${member.user.role}`}>
                          {member.user.role_display || getRoleLabel(member.user.role)}
                        </span>
                      ) : (
                        "\u2014"
                      )}
                    </td>
                    <td>
                      <span className="responsibility-badge">
                        {member.project_role_display ||
                          getProjectRoleLabel(member.project_role)}
                      </span>
                    </td>
                    <td>{member.added_by_username || "\u2014"}</td>
                    {isAdmin && (
                      <td>
                        <button
                          type="button"
                          className="button button-danger button-small"
                          onClick={() => setMemberToRemove(member)}
                          aria-label={`Remove ${username}`}
                        >
                          Remove
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {memberToRemove && (
        <ConfirmDialog
          title="Remove project member"
          message={`Remove ${
            memberToRemove.user?.username || "this user"
          } from this project? Their user account will not be deleted.`}
          confirmLabel="Remove member"
          busy={removing}
          onConfirm={confirmRemoveMember}
          onCancel={() => setMemberToRemove(null)}
        />
      )}
    </section>
  );
}
