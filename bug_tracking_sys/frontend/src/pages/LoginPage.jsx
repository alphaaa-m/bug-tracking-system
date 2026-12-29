import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { getDashboardPath } from "../auth/roles.js";

export default function LoginPage() {
  const { status, user, login, checkSession } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === "unknown") {
      checkSession();
    }
  }, [status, checkSession]);

  if (status === "authenticated" && user) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  if (status === "unknown" || status === "checking") {
    return (
      <section className="session-check" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <h1>Checking your session&hellip;</h1>
        <p>Verifying whether you are already signed in.</p>
      </section>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedIdentifier = identifier.trim();
    const nextFieldErrors = {};

    if (!trimmedIdentifier) {
      nextFieldErrors.identifier = "Username or email is required.";
    }
    if (!password) {
      nextFieldErrors.password = "Password is required.";
    }

    setFieldErrors(nextFieldErrors);
    setFormError("");

    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const loggedInUser = await login({
        identifier: trimmedIdentifier,
        password,
      });
      navigate(getDashboardPath(loggedInUser?.role), { replace: true });
    } catch (error) {
      const serverFields = extractFieldErrors(error);
      const mappedFieldErrors = {};
      if (serverFields.identifier) {
        mappedFieldErrors.identifier = serverFields.identifier;
      }
      if (serverFields.password) {
        mappedFieldErrors.password = serverFields.password;
      }

      const generalDetail =
        serverFields.detail || serverFields.non_field_errors || null;

      if (generalDetail) {
        setFormError(generalDetail);
      } else if (Object.keys(mappedFieldErrors).length > 0) {
        setFieldErrors(mappedFieldErrors);
      } else {
        setFormError(getErrorMessage(error, "Unable to log in. Please try again."));
      }
      if (Object.keys(mappedFieldErrors).length > 0) {
        setFieldErrors(mappedFieldErrors);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page" aria-labelledby="login-heading">
      <div className="auth-card">
        <span className="eyebrow">Secure access</span>
        <h1 id="login-heading">Log in</h1>
        <p className="auth-description">
          Sign in with your username or email address to access your role-based workspace.
        </p>

        {status === "error" && (
          <div className="alert alert-warning" role="alert">
            We could not verify an existing session. You can still try logging in.
          </div>
        )}

        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="login-identifier">Username or email</label>
            <input
              id="login-identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              aria-invalid={Boolean(fieldErrors.identifier)}
              aria-describedby={fieldErrors.identifier ? "login-identifier-error" : undefined}
              disabled={submitting}
            />
            {fieldErrors.identifier && (
              <p id="login-identifier-error" className="field-error">
                {fieldErrors.identifier}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
              disabled={submitting}
            />
            {fieldErrors.password && (
              <p id="login-password-error" className="field-error">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button type="submit" className="button button-primary button-block" disabled={submitting}>
            {submitting ? "Logging in\u2026" : "Log in"}
          </button>
        </form>

        <p className="auth-footer-note">
          <Link to="/">Back to welcome page</Link>
        </p>
      </div>
    </section>
  );
}
