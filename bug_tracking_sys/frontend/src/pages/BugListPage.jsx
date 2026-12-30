import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { getBugFilterOptions, listBugs } from "../api/bugs.js";
import { getErrorMessage } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { canReportBugs } from "../auth/roles.js";
import { PriorityBadge, SeverityBadge, StatusBadge } from "../components/BugBadges.jsx";
import { formatDateTime } from "../utils/format.js";

const DEFAULT_FILTERS = {
  search: "",
  status: "",
  severity: "",
  priority: "",
  assignee: "",
  project: "",
  module: "",
  created_from: "",
  created_to: "",
  sort: "-created_at",
  page_size: "20",
};

const FILTER_FIELDS = [
  "search",
  "status",
  "severity",
  "priority",
  "assignee",
  "project",
  "module",
  "created_from",
  "created_to",
];

const SORT_OPTIONS = [
  { value: "-created_at", label: "Newest first" },
  { value: "created_at", label: "Oldest first" },
  { value: "priority", label: "Priority (highest first)" },
  { value: "-priority", label: "Priority (lowest first)" },
  { value: "severity", label: "Severity (highest first)" },
  { value: "-severity", label: "Severity (lowest first)" },
  { value: "status", label: "Status" },
  { value: "title", label: "Title (A-Z)" },
  { value: "-title", label: "Title (Z-A)" },
  { value: "-updated_at", label: "Recently updated" },
  { value: "bug_id", label: "Bug ID" },
];

const PAGE_SIZE_OPTIONS = ["10", "20", "50", "100"];

export default function BugListPage() {
  const { user } = useAuth();
  const location = useLocation();
  const canReport = canReportBugs(user);
  const [flash] = useState(location.state?.flash || "");
  const [flashType] = useState(location.state?.flashType || "success");

  const [draft, setDraft] = useState({ ...DEFAULT_FILTERS });
  const [query, setQuery] = useState({ ...DEFAULT_FILTERS, page: 1 });

  const [options, setOptions] = useState(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");

  const [bugs, setBugs] = useState([]);
  const [meta, setMeta] = useState({
    count: 0,
    page: 1,
    totalPages: 0,
    next: null,
    previous: null,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const loadOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError("");
    try {
      setOptions(await getBugFilterOptions());
    } catch (error) {
      setOptionsError(getErrorMessage(error, "Unable to load filter options."));
    } finally {
      setOptionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError("");
      try {
        const data = await listBugs(query);
        if (cancelled) {
          return;
        }
        setBugs(data.results);
        setMeta({
          count: data.count,
          page: data.page,
          totalPages: data.totalPages,
          next: data.next,
          previous: data.previous,
        });
      } catch (error) {
        if (cancelled) {
          return;
        }
        setBugs([]);
        setLoadError(getErrorMessage(error, "Unable to load bugs."));
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [query, reloadToken]);

  function updateDraft(field, value) {
    setDraft((previous) => {
      if (field === "project" && previous.module) {
        const selectedModule = (options?.modules || []).find(
          (module) => String(module.id) === String(previous.module),
        );
        if (selectedModule && String(selectedModule.project) !== String(value)) {
          return { ...previous, project: value, module: "" };
        }
      }
      return { ...previous, [field]: value };
    });
  }

  function handleApply(event) {
    event.preventDefault();
    setQuery({ ...draft, page: 1 });
  }

  function handleClear() {
    const cleared = { ...DEFAULT_FILTERS, page: 1 };
    setDraft({ ...DEFAULT_FILTERS });
    setQuery(cleared);
  }

  function handleSortChange(event) {
    const sort = event.target.value;
    setDraft((previous) => ({ ...previous, sort }));
    setQuery((previous) => ({ ...previous, ...draft, sort, page: 1 }));
  }

  function handlePageSizeChange(event) {
    const page_size = event.target.value;
    setDraft((previous) => ({ ...previous, page_size }));
    setQuery((previous) => ({ ...previous, ...draft, page_size, page: 1 }));
  }

  function goToPage(page) {
    setQuery((previous) => ({ ...previous, page }));
  }

  const hasActiveFilters = FILTER_FIELDS.some(
    (field) => String(query[field] || "").trim() !== "",
  );
  const visibleModules = (options?.modules || []).filter(
    (module) =>
      !draft.project || String(module.project) === String(draft.project),
  );
  const currentPage = meta.page || 1;
  const totalPages = Math.max(meta.totalPages, 1);

  return (
    <section className="bugs-page" aria-labelledby="bugs-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow">Bugs</span>
          <h1 id="bugs-heading">Bug reports</h1>
          <p className="page-lead">
            Search and filter bugs across the projects you are authorized to
            access. Results only include bugs you have permission to view.
          </p>
        </div>
        {canReport && (
          <Link to="/bugs/new" className="button button-primary">
            Report Bug
          </Link>
        )}
      </div>

      {flash && (
        <div
          className={`alert ${flashType === "warning" ? "alert-warning" : "alert-success"}`}
          role={flashType === "warning" ? "alert" : "status"}
        >
          {flash}
        </div>
      )}

      <section className="panel" aria-labelledby="bug-filters-heading">
        <div className="panel-header">
          <h2 id="bug-filters-heading">Search and filter bugs</h2>
          {options && (
            <span className="panel-count">
              {options.projects.length} project
              {options.projects.length === 1 ? "" : "s"} available
            </span>
          )}
        </div>

        {optionsLoading && (
          <p className="loading-message" role="status">
            Loading filter options&hellip;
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
              Retry filter options
            </button>
          </div>
        )}

        <form
          className="filter-grid"
          onSubmit={handleApply}
          aria-label="Search and filter bugs"
        >
          <div className="form-field filter-search">
            <label htmlFor="bug-search">Search bugs</label>
            <input
              id="bug-search"
              name="search"
              type="search"
              value={draft.search}
              onChange={(event) => updateDraft("search", event.target.value)}
              placeholder="Bug ID, title, description, steps..."
            />
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-status">Status</label>
            <select
              id="bug-filter-status"
              name="status"
              value={draft.status}
              onChange={(event) => updateDraft("status", event.target.value)}
            >
              <option value="">All statuses</option>
              {(options?.statuses || []).map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-severity">Severity</label>
            <select
              id="bug-filter-severity"
              name="severity"
              value={draft.severity}
              onChange={(event) => updateDraft("severity", event.target.value)}
            >
              <option value="">All severities</option>
              {(options?.severities || []).map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-priority">Priority</label>
            <select
              id="bug-filter-priority"
              name="priority"
              value={draft.priority}
              onChange={(event) => updateDraft("priority", event.target.value)}
            >
              <option value="">All priorities</option>
              {(options?.priorities || []).map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-assignee">Assignee</label>
            <select
              id="bug-filter-assignee"
              name="assignee"
              value={draft.assignee}
              onChange={(event) => updateDraft("assignee", event.target.value)}
            >
              <option value="">All assignees</option>
              <option value="unassigned">Unassigned</option>
              {(options?.assignees || []).map((assignee) => (
                <option key={assignee.id} value={String(assignee.id)}>
                  {assignee.username}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-project">Project</label>
            <select
              id="bug-filter-project"
              name="project"
              value={draft.project}
              onChange={(event) => updateDraft("project", event.target.value)}
            >
              <option value="">All projects</option>
              {(options?.projects || []).map((project) => (
                <option key={project.id} value={String(project.id)}>
                  {project.name} ({project.project_key})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-module">Module</label>
            <select
              id="bug-filter-module"
              name="module"
              value={draft.module}
              onChange={(event) => updateDraft("module", event.target.value)}
            >
              <option value="">All modules</option>
              {visibleModules.map((module) => (
                <option key={module.id} value={String(module.id)}>
                  {module.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-created-from">Created from</label>
            <input
              id="bug-filter-created-from"
              name="created_from"
              type="date"
              value={draft.created_from}
              onChange={(event) =>
                updateDraft("created_from", event.target.value)
              }
            />
          </div>

          <div className="form-field">
            <label htmlFor="bug-filter-created-to">Created to</label>
            <input
              id="bug-filter-created-to"
              name="created_to"
              type="date"
              value={draft.created_to}
              onChange={(event) => updateDraft("created_to", event.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="bug-sort">Sort by</label>
            <select
              id="bug-sort"
              name="sort"
              value={draft.sort}
              onChange={handleSortChange}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="bug-page-size">Results per page</label>
            <select
              id="bug-page-size"
              name="page_size"
              value={draft.page_size}
              onChange={handlePageSizeChange}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} per page
                </option>
              ))}
            </select>
          </div>

          <div className="form-actions filter-actions">
            <button type="submit" className="button button-primary">
              Apply filters
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={handleClear}
            >
              Clear filters
            </button>
          </div>
        </form>
      </section>

      <section className="panel" aria-labelledby="bug-list-heading">
        <div className="panel-header">
          <h2 id="bug-list-heading">Bug reports</h2>
          {!loading && !loadError && (
            <span className="panel-count">{meta.count} total</span>
          )}
        </div>

        {loading && (
          <p className="loading-message" role="status">
            Loading bugs&hellip;
          </p>
        )}

        {!loading && loadError && (
          <div className="alert alert-error" role="alert">
            <p>{loadError}</p>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => setReloadToken((value) => value + 1)}
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !loadError && bugs.length === 0 && (
          <div className="empty-state-panel">
            <p className="empty-state">
              {hasActiveFilters
                ? "No bugs match your current search and filters."
                : "No bugs have been reported yet."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={handleClear}
              >
                Clear filters
              </button>
            ) : (
              canReport && (
                <Link
                  to="/bugs/new"
                  className="button button-primary button-small"
                >
                  Report the first bug
                </Link>
              )
            )}
          </div>
        )}

        {!loading && !loadError && bugs.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Bug ID</th>
                    <th scope="col">Title</th>
                    <th scope="col">Project</th>
                    <th scope="col">Module</th>
                    <th scope="col">Severity</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Status</th>
                    <th scope="col">Reporter</th>
                    <th scope="col">Created</th>
                    <th scope="col">Attachments</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {bugs.map((bug) => (
                    <tr key={bug.id}>
                      <td>
                        <Link
                          to={`/bugs/${bug.id}`}
                          className="bug-id-link"
                        >
                          {bug.bug_id}
                        </Link>
                      </td>
                      <td>
                        <Link
                          to={`/bugs/${bug.id}`}
                          className="bug-title-link"
                        >
                          {bug.title}
                        </Link>
                      </td>
                      <td>
                        <span className="project-key-badge">
                          {bug.project_key || bug.project_name}
                        </span>
                      </td>
                      <td>{bug.module_name}</td>
                      <td>
                        <SeverityBadge
                          value={bug.severity}
                          label={bug.severity_display}
                        />
                      </td>
                      <td>
                        <PriorityBadge
                          value={bug.priority}
                          label={bug.priority_display}
                        />
                      </td>
                      <td>
                        <StatusBadge
                          value={bug.status}
                          label={bug.status_display}
                        />
                      </td>
                      <td>{bug.reporter_username}</td>
                      <td>{formatDateTime(bug.created_at)}</td>
                      <td>{bug.attachments_count ?? 0}</td>
                      <td>
                        <div className="table-actions">
                          <Link
                            to={`/bugs/${bug.id}`}
                            className="button button-secondary button-small"
                            aria-label={`View ${bug.bug_id}`}
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <nav className="pagination-bar" aria-label="Bug pagination">
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => goToPage(currentPage - 1)}
                disabled={loading || currentPage <= 1}
              >
                Previous
              </button>
              <span className="pagination-summary">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => goToPage(currentPage + 1)}
                disabled={
                  loading ||
                  currentPage >= meta.totalPages ||
                  meta.next === null
                }
              >
                Next
              </button>
            </nav>
          </>
        )}
      </section>
    </section>
  );
}
