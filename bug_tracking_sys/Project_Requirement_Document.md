# Product Requirements Document (PRD)
## Bug Tracking and Automated Python Code Analysis System

**Version:** 1.0  
**Date:** 28 October 2026  
**Project Type:** Web-Based Software Engineering Project  
**Frontend:** React.js  
**Backend:** Python Django  
**Code Analysis Tools:** Pylint, Pyflakes, Bandit  
**Primary Users:** Testers, Developers, Team Leads, Managers, Administrators

---

## 1. Project Overview

### 1.1 Purpose

The Bug Tracking and Automated Python Code Analysis System is a web application designed to help software development teams report, assign, track, and resolve software bugs. It also provides an automated code scanning feature that analyzes uploaded Python files for common programming errors, code quality issues, and potential security vulnerabilities.

The system centralizes bug management, improves communication between team members, maintains a complete history of bug-related activities, and provides dashboards for monitoring project progress.

### 1.2 Problem Statement

Software development teams often manage bugs through spreadsheets, chat messages, or disconnected tools. This makes it difficult to track bug ownership, monitor progress, verify fixes, and maintain an accurate history of changes.

Manual code reviews can also miss common programming mistakes and potential security problems.

This project addresses these challenges through a centralized bug tracking platform with role-based access, workflow management, automated Python code analysis, notifications, and reporting.

### 1.3 Project Objectives

- Provide a centralized platform for reporting and managing bugs.
- Enforce role-based access for all five user roles.
- Support project creation and team membership management.
- Establish a consistent bug assignment, resolution, and verification workflow.
- Detect common Python code issues using Pylint, Pyflakes, and Bandit.
- Convert detected code issues into trackable bug reports.
- Maintain comments and an audit trail for bug activities.
- Provide dashboards, search, filters, and notifications.
- Deliver a user-friendly interface using React.js and Django.

### 1.4 Project Scope

The system will support bug tracking for software projects and automated analysis of uploaded Python source files.

**Included in scope**

- User authentication and role-based permissions.
- Project and project member management.
- Manual bug reporting and file attachments.
- Automated Python code scanning.
- Bug assignment, status tracking, and verification.
- Comments, history, and notifications.
- Search, filters, dashboards, and reports.
- A welcome page with login, feature information, project information, and exit functionality.

**Out of scope for the initial version**

- Scanning programming languages other than Python.
- Automatically fixing source code.
- Analyzing complete applications or repositories.
- Running uploaded Python programs.
- Guaranteed detection of every logical error.
- Integration with external issue trackers such as Jira.
- Native mobile applications.
- Advanced team collaboration features such as real-time video calls.

---

## 2. Technology Stack

| Component | Technology | Purpose |
|---|---|---|
| Frontend | React.js | User interface and interactive dashboards |
| Backend | Python Django | Business logic, authentication, APIs, and permissions |
| API layer | Django REST Framework | Communication between React and Django |
| Database | PostgreSQL | Persistent storage of users, projects, bugs, comments, and scan results |
| Static analysis | Pylint | Code quality and programming issue detection |
| Static analysis | Pyflakes | Detection of common Python errors and unused or undefined names |
| Security analysis | Bandit | Detection of common security-related coding patterns |
| File handling | Django file storage | Screenshots, attachments, and uploaded source files |
| Authentication | Django authentication with session or token-based API authentication | Secure login and logout |
| Charts | Recharts or Chart.js | Dashboard visualizations |
| Testing | Django tests, pytest, and React Testing Library | Backend and frontend testing |
| Version control | Git and GitHub | Source code management and collaboration |

### 2.1 Architecture

The application will follow a client-server architecture.

```text
                    Users
                      |
                      v
              React.js Frontend
                      |
                 HTTP / REST API
                      |
                      v
              Django Backend
                      |
          +-----------+-----------+
          |           |           |
          v           v           v
      PostgreSQL   File Storage  Code Scanner
                                  |
                         +--------+--------+
                         |        |        |
                         v        v        v
                      Pylint  Pyflakes  Bandit
                         |
                         v
                  Scan Results
                         |
                         v
                Automatic Bug Creation
```

React.js will handle presentation and user interactions. Django will validate requests, enforce permissions, manage database operations, execute code analysis, and generate notifications.

The frontend must never be treated as the security boundary. All permissions and business rules must be enforced by the backend.

---

## 3. User Roles and Permissions

The system will support five roles.

### 3.1 Tester

**Responsibilities**

- Create and submit bug reports.
- View bugs in assigned projects.
- Add comments and attachments.
- Track bug status and assignment.
- Verify fixes.
- Close verified bugs or reopen bugs that are not fixed.
- View relevant project dashboards.

### 3.2 Developer

**Responsibilities**

- View bugs assigned to them.
- Review bug descriptions, reproduction steps, and attachments.
- Update assigned bugs to In Progress and Fixed.
- Add technical comments.
- View their assigned workload and relevant project reports.

### 3.3 Team Lead

**Responsibilities**

- View bugs across their assigned projects.
- Assign and reassign bugs to developers.
- Manage bug triage and workflow.
- Mark bugs as Duplicate or Rejected.
- Monitor team workload and bug resolution.
- Review code scan findings.

### 3.4 Manager

**Responsibilities**

- View project progress and reports.
- Monitor bug counts by status, severity, and developer.
- Review critical and overdue issues.
- Monitor team performance and project health.
- View project information and relevant bug details.

### 3.5 Administrator

**Responsibilities**

- Create, edit, activate, and deactivate users.
- Assign and change user roles.
- Manage projects and project memberships.
- Access system-wide information and reports.
- Configure system-level settings.

The Administrator has system-wide access. Other roles must be restricted to the projects and information they are authorized to access.

### 3.6 Permission Matrix

| Feature | Tester | Developer | Team Lead | Manager | Administrator |
|---|---|---|---|---|---|
| Login and logout | Yes | Yes | Yes | Yes | Yes |
| Report bugs | Yes | Optional | Optional | No by default | Yes |
| View project bugs | Member projects | Member projects | Assigned projects | Authorized projects | All |
| Update assigned bug | Limited | Yes | Yes | No | Yes |
| Assign bugs | No | No | Yes | No | Yes |
| Verify and close bugs | Yes | No | Optional | No | Yes |
| Mark Duplicate or Rejected | No | No | Yes | No | Yes |
| Add comments | Yes | Yes | Yes | Read-only by default | Yes |
| Run Python code scans | Yes | Yes | Yes | View-only | Yes |
| Manage users and roles | No | No | No | No | Yes |
| Create and edit projects | No | No | Optional | Optional | Yes |
| View dashboards | Project-level | Personal and project-level | Team-level | Project and organization-level | System-wide |

**Permission note:** This matrix is the proposed default. Project creation and editing can be restricted to Administrators in the initial version to keep access control simple. Project membership must be checked on every protected API endpoint.

---

## 4. Functional Requirements

## 4.1 Welcome Page and Authentication

**Module:** Welcome Page and Login

The application will provide an initial welcome screen, implemented in the requested `welcome_page.py` if a Python desktop launcher is retained.

### Requirements

- Display the project name and a short description.
- Provide a Login button or login form.
- Provide a Features pop-up describing the system's capabilities.
- Provide an About Project pop-up containing the project description.
- Provide an Exit button to close the launcher.
- Display the course name, instructor name, and group members at the bottom.
- Authenticate users through the Django backend.
- Redirect users to the appropriate dashboard after successful login.
- Display an appropriate error message for invalid credentials.
- Support logout and invalidate the active session.
- Prevent deactivated users from logging in.

**Implementation clarification:** Since the required frontend is React.js, the recommended implementation is a web-based welcome page and login screen. The requested `welcome_page.py` can be retained as an optional Python desktop launcher that opens the web application. A separate Python GUI is not necessary for the web version.

### Acceptance criteria

- Valid credentials allow access.
- Invalid credentials are rejected.
- Deactivated accounts cannot log in.
- Logout prevents access to protected pages without a valid session.
- Each role sees only its permitted features.

## 4.2 User Management

**Module:** User and Access Management

### Requirements

- The Administrator can create a user account.
- The Administrator can edit user details.
- The Administrator can assign one of the five roles.
- The Administrator can deactivate or reactivate accounts.
- Each user must have a unique username and email address.
- Passwords must be stored securely using Django's password hashing.
- Users cannot grant themselves additional permissions.
- The system records user creation, role changes, and account deactivation.

### Acceptance criteria

- Duplicate usernames and email addresses are rejected.
- Only authorized Administrators can manage user accounts.
- Deactivated users cannot access protected endpoints.
- Role changes take effect on subsequent authorization checks.

## 4.3 Project Management

**Module:** Project Management

### Requirements

- Create projects with a name, description, project key, start date, and optional end date.
- Edit project information.
- Add or remove project members.
- Assign project members their relevant project responsibilities.
- Associate bugs and code scans with a project.
- Prevent unauthorized users from accessing private project information.
- Display project details, members, and progress.

### Acceptance criteria

- Project keys must be unique.
- Only authorized users can create or edit projects.
- A bug must belong to a valid project.
- Users can access only projects they are authorized to view.

## 4.4 Manual Bug Reporting

**Module:** Bug Reporting

### Bug report fields

| Field | Description | Required |
|---|---|---|
| Title | Short summary of the issue | Yes |
| Description | Detailed explanation | Yes |
| Steps to reproduce | Steps to reproduce the problem | Yes |
| Expected result | Intended behavior | Yes |
| Actual result | Observed behavior | Yes |
| Severity | Impact of the issue | Yes |
| Priority | Urgency of fixing the issue | Yes |
| Module | Affected component | Yes |
| Environment | Operating system, browser, version, or test environment | Yes |
| Project | Project where the bug exists | Yes |
| Attachments | Screenshots, logs, or supporting files | No |
| Reporter | Authenticated user submitting the bug | Automatic |
| Source type | Manual or automated scan | Automatic |

### Severity levels

- Critical: Causes a major system failure, serious security risk, or loss of essential functionality.
- High: Significantly affects an important feature.
- Medium: Affects functionality but has a reasonable workaround.
- Low: Minor issue with limited impact.

### Priority levels

- Urgent: Requires immediate attention.
- High: Should be addressed promptly.
- Medium: Can be scheduled in the normal development cycle.
- Low: Can be addressed when resources are available.

Severity describes the impact of the issue. Priority describes how urgently the team should fix it.

### Requirements

- Generate a unique bug ID.
- Record the reporter and creation timestamp automatically.
- Validate required fields.
- Allow multiple permitted attachments.
- Validate file type and file size.
- Associate the bug with a project and module.
- Check for possible duplicate bugs before final submission.
- Allow authorized users to edit permitted bug fields.
- Preserve the bug's history when its details change.

### Duplicate detection

The system will compare a new report against existing bugs using:

- Similarity between titles.
- Similarity between descriptions.
- Matching project and module.
- Matching or related reproduction details.

The system will display likely duplicates with their IDs, titles, and statuses.

Duplicate detection is advisory. A Team Lead can review the suggestions and decide whether to mark a bug as Duplicate. The system must not automatically reject a valid report based only on text similarity.

### Acceptance criteria

- A valid report creates a bug with a unique ID.
- Missing required fields produce validation errors.
- Unauthorized users cannot submit bugs to inaccessible projects.
- Permitted attachments are stored and linked to the bug.
- Potential duplicates are displayed before submission.

## 4.5 Automated Python Code Scanning

**Module:** Automated Code Analysis

### Purpose

Allow users to upload a Python source file and analyze it with Pylint, Pyflakes, and Bandit.

The system will detect common programming mistakes, code quality issues, and selected security risks.

### Supported input

- Python source files with the `.py` extension.
- Files that satisfy the configured size limit.
- Files submitted by authenticated users who have permission to scan the selected project.

### Scan workflow

1. The user opens the Code Scan module.
2. The user selects a project and uploads a `.py` file.
3. The backend validates the file.
4. The backend runs Pylint, Pyflakes, and Bandit.
5. The system collects the findings from each tool.
6. The findings are normalized into a common format.
7. The system displays the findings and their source locations.
8. The system creates a bug report for each qualifying finding.
9. The scan summary and generated bug IDs are displayed.

### Code scan result fields

| Field | Description |
|---|---|
| Scan ID | Unique identifier for the scan |
| Project | Associated project |
| Uploaded filename | Name of the analyzed file |
| Tool | Pylint, Pyflakes, or Bandit |
| Rule ID | Tool-specific issue identifier |
| Message | Description of the finding |
| Line number | Source line where the issue was detected |
| Column number | Source column, when available |
| Severity | Normalized severity |
| Confidence | Confidence level, if supplied by the tool |
| Source type | `auto` |
| Generated bug ID | ID of the associated bug |
| Scan status | Pending, Running, Completed, or Failed |
| Scan timestamp | Date and time of the scan |

### Severity mapping

The system will normalize tool-specific severities into Critical, High, Medium, and Low.

Example mapping:

| Tool finding | Suggested system severity |
|---|---|
| High-impact security finding | High or Critical, depending on risk |
| Undefined name or serious runtime-related warning | Medium or High, based on context |
| Potential code-quality issue | Low or Medium |
| Minor style issue | Low |

Severity mapping must be configurable and should retain the original tool severity and rule ID. The tool's own severity should not be treated as a guaranteed measure of actual impact.

### Automatic bug creation

Each qualifying finding will generate a bug containing:

- A title derived from the tool name and rule.
- A description containing the finding message.
- The uploaded filename and line number.
- The tool name and rule ID.
- The scan ID.
- The associated project and module.
- The mapped severity and a default priority.
- `source_type = auto`.

The system must retain a reference between the scan finding and its generated bug.

### Duplicate prevention

Repeated scans may detect the same issue. The system should avoid creating unnecessary duplicate bugs.

A suggested matching key is:

`project + file path + tool + rule ID + normalized finding location`

The system can also compare the finding message when deciding whether a new finding matches an existing one.

If a matching finding already exists, the scan result should link to the existing bug rather than create another one. The system should still preserve the new scan result.

### Scan security requirements

- Do not execute uploaded Python files.
- Run static analysis tools in a controlled environment.
- Apply file size limits and validate file extensions.
- Generate safe temporary filenames.
- Restrict access to uploaded files and scan results.
- Apply timeouts and resource limits to scanning operations.
- Prevent command injection by invoking tools with argument lists rather than building shell commands from uploaded filenames.
- Store only the files and scan artifacts required by the system's retention policy.

### Limitations

Pylint, Pyflakes, and Bandit analyze source code using predefined rules and static analysis techniques. They can detect many common errors, code quality problems, and potential security weaknesses, but they cannot guarantee that every logical error, runtime failure, or security vulnerability will be found.

The results may include false positives or miss issues that depend on runtime behavior, external services, configuration, or application-specific business rules.

This limitation must be documented in the application's About or Code Scan information and explained during the final viva.

### Acceptance criteria

- A valid Python file can be uploaded and scanned.
- Findings from all three tools are displayed when those tools complete successfully.
- Each finding includes a message, tool name, and line number when provided by the tool.
- Severity is mapped to the system's standard severity levels.
- Each qualifying finding is linked to a generated bug.
- Repeated scans do not unnecessarily create duplicate bugs.
- Invalid files and failed scans produce clear error messages.
- Uploaded Python code is analyzed but never executed.

## 4.6 Bug Assignment and Status Tracking

**Module:** Bug Lifecycle Management

### Bug statuses

The system will support the following statuses:

- New
- Assigned
- In Progress
- Fixed
- Verified
- Closed
- Reopened
- Duplicate
- Rejected

Duplicate and Rejected are terminal triage outcomes for ordinary workflow purposes. Authorized users may reopen or correct them through a controlled action if the original decision was incorrect.

### Proposed workflow

```mermaid
flowchart TD
    A[New] --> B[Assigned]
    B --> C[In Progress]
    C --> D[Fixed]
    D --> E{Tester verifies fix}
    E -->|Pass| F[Verified]
    F --> G[Closed]
    E -->|Fail| H[Reopened]
    H --> B
    A --> I[Duplicate]
    A --> J[Rejected]
    B --> I
    B --> J
```

The Team Lead assigns or reassigns bugs to Developers. Developers work on assigned bugs and mark them Fixed when the issue is resolved. The Tester verifies the fix and either closes the bug or reopens it.

### Transition rules

| Action | Authorized role | Result |
|---|---|---|
| Submit a new report | Tester or other permitted reporter | New |
| Assign a bug | Team Lead | Assigned |
| Start work | Assigned Developer | In Progress |
| Submit fix | Assigned Developer | Fixed |
| Verify fix | Tester | Verified |
| Close verified bug | Tester | Closed |
| Reject a failed verification | Tester | Reopened |
| Mark as duplicate | Team Lead | Duplicate |
| Reject an invalid report | Team Lead | Rejected |

The implementation must define permitted transitions and enforce them in Django. Administrators may have controlled override permissions, but all overrides must be logged.

### Additional requirements

- Record the assigned developer and assignment timestamp.
- Record every status change.
- Require a reason when rejecting or marking a bug as Duplicate.
- Allow the Tester to reopen a Closed bug when the issue returns.
- Prevent Developers from closing their own bugs through the ordinary workflow.
- Notify relevant users when assignments or statuses change.

### Acceptance criteria

- Only authorized users can perform workflow transitions.
- Invalid transitions are rejected by the backend.
- Every status change generates a history record.
- The Tester can verify a fix and close or reopen the bug.
- Duplicate and Rejected outcomes retain their history.

## 4.7 Comments and Activity History

**Module:** Bug Collaboration and Audit Trail

### Comments

- Users with access to a bug can add comments.
- Each comment includes its author and timestamp.
- Comments are displayed in chronological order.
- Comments are linked to the corresponding bug.
- Users cannot comment on bugs they are not authorized to access.

### History log

The system will record:

- Bug creation.
- Title and description changes.
- Severity and priority changes.
- Module and environment changes.
- Assignment and reassignment.
- Status changes.
- Duplicate and Rejected decisions.
- Relevant verification and closure actions.
- Other important administrative changes.

### History record fields

- Bug ID.
- User who performed the action.
- Action type.
- Field changed.
- Previous value.
- New value.
- Timestamp.
- Optional explanation or reason.

History records should be append-only through normal application operations. Users must not be able to edit or delete audit records through the standard interface.

### Acceptance criteria

- Comments show the correct author and time.
- Each important change creates a history entry.
- Status changes preserve the previous and new values.
- Unauthorized users cannot modify audit records.

## 4.8 Search and Filtering

**Module:** Bug Search

### Requirements

- Search bugs by ID, title, description, and relevant keywords.
- Filter by status.
- Filter by severity.
- Filter by assigned developer.
- Filter by creation date or date range.
- Filter by module.
- Filter by project.
- Combine multiple filters.
- Sort results by creation date, priority, severity, and status.
- Paginate large result sets.

### Acceptance criteria

- Search results contain only bugs the user is authorized to access.
- Multiple filters work together.
- Clearing filters restores the permitted result set.
- Empty searches and no-result cases display clear messages.

## 4.9 Dashboard and Reports

**Module:** Analytics and Reporting

The system will display dashboards based on the current user's role and project permissions.

### Dashboard metrics

- Total bugs.
- Open bugs.
- Closed bugs.
- Critical bugs.
- Bugs by status.
- Bugs by severity.
- Bugs by developer.
- Newly reported bugs over time.
- Resolved bugs over time.
- Project progress overview.
- Code scan findings and generated bugs.

### Role-specific dashboards

**Tester dashboard**

- Bugs reported by the Tester.
- Bugs awaiting verification.
- Reopened bugs.
- Recently updated bugs.

**Developer dashboard**

- Bugs assigned to the Developer.
- Bugs in progress.
- Bugs awaiting fixes.
- Fixed bugs awaiting verification.

**Team Lead dashboard**

- Bugs awaiting assignment.
- Team workload.
- Bugs by severity and status.
- Unassigned critical bugs.
- Bugs requiring triage.

**Manager dashboard**

- Project-level progress.
- Open versus closed bugs.
- Critical issue counts.
- Bug trends and team workload.

**Administrator dashboard**

- System-wide project and bug summaries.
- User counts by role.
- Active and deactivated accounts.
- Overall code scan activity.

### Reporting requirements

- Support project-level summaries.
- Support filtering reports by date and project.
- Display charts and summary cards.
- Calculate progress using a documented formula.

Suggested progress formula:

`Project progress (%) = Closed bugs / Total bugs × 100`

This measures bug closure progress, not overall software completion. Projects with no bugs should display an appropriate empty state instead of dividing by zero.

### Acceptance criteria

- Dashboard metrics match the underlying authorized records.
- Filters update the relevant charts and counts.
- Managers cannot access unauthorized projects.
- Project progress is calculated consistently.

## 4.10 Notifications

**Module:** Notification Management

### Notification events

- Bug assigned to a Developer.
- Bug reassigned.
- Bug status changed.
- New comment added.
- Fix submitted for verification.
- Bug reopened.
- Critical bug reported.
- Code scan completed or failed.

### Requirements

- Display notifications inside the application.
- Include the related bug or scan ID.
- Record the recipient and creation time.
- Track whether a notification has been read.
- Allow users to mark notifications as read.
- Notify only relevant authorized users.

Email notifications may be added in a later version. In-app notifications are required for the initial version.

### Acceptance criteria

- Relevant users receive notifications for configured events.
- Notifications link to the associated record.
- Users cannot read another user's private notifications.
- Read status is stored correctly.

---

## 5. Non-Functional Requirements

### 5.1 Security

- Use Django's authentication and authorization mechanisms.
- Hash passwords using Django's supported password hashing.
- Enforce role and project permissions on the backend.
- Protect against SQL injection through Django ORM or parameterized queries.
- Apply CSRF protection when using session-based authentication.
- Configure secure CORS policies for the React frontend.
- Validate all user input and file uploads.
- Restrict file downloads to authorized users.
- Keep credentials and secret keys out of source control.
- Log security-relevant events.

### 5.2 Performance

- Normal page and API requests should target a response time of under two seconds under the agreed test workload.
- Large bug lists must use pagination.
- Code scans must not block ordinary API requests for long periods.
- Scan operations should support timeouts and clear progress or status indicators.

For the initial version, scans may run synchronously for small files if the implementation remains responsive. A background task queue such as Celery can be introduced if scan durations or workload require it.

### 5.3 Reliability

- Validate data before saving it.
- Use database transactions for operations that must succeed or fail together.
- Preserve existing bugs and history when scan operations fail.
- Report individual tool failures without silently presenting incomplete results as complete.
- Back up the database and required uploaded files according to the deployment plan.

### 5.4 Usability

- Provide a consistent navigation layout.
- Use clear labels and understandable error messages.
- Make critical bugs easy to identify.
- Provide empty states, loading states, and error states.
- Ensure forms work with common desktop screen sizes.
- Use accessible colors and controls.

### 5.5 Maintainability

- Separate frontend components from backend business logic.
- Use reusable React components.
- Organize Django code into logical applications.
- Keep scan execution, finding normalization, and bug creation in separate services.
- Maintain API documentation.
- Write automated tests for permissions and workflow rules.

---

## 6. Proposed Database Design

The following entities represent the recommended initial database structure.

### 6.1 User

- `id`
- `username`
- `email`
- `password`
- `role`
- `is_active`
- `created_at`
- `updated_at`

Use Django's custom user model or extend its authentication model appropriately.

### 6.2 Project

- `id`
- `name`
- `project_key`
- `description`
- `start_date`
- `end_date`
- `created_by`
- `created_at`
- `updated_at`

### 6.3 ProjectMembership

- `id`
- `project_id`
- `user_id`
- `project_role`
- `joined_at`

The combination of project and user must be unique.

### 6.4 Module

- `id`
- `project_id`
- `name`
- `description`

A module belongs to a project.

### 6.5 Bug

- `id`
- `project_id`
- `module_id`
- `reporter_id`
- `assignee_id`
- `title`
- `description`
- `steps_to_reproduce`
- `expected_result`
- `actual_result`
- `severity`
- `priority`
- `environment`
- `status`
- `source_type`
- `duplicate_of_id`
- `rejection_reason`
- `created_at`
- `updated_at`
- `closed_at`

`source_type` must support at least `manual` and `auto`. `duplicate_of_id` references the original bug when a report is marked as Duplicate.

### 6.6 Attachment

- `id`
- `bug_id`
- `uploaded_by_id`
- `original_filename`
- `stored_filename`
- `file_path`
- `content_type`
- `file_size`
- `created_at`

### 6.7 Comment

- `id`
- `bug_id`
- `user_id`
- `body`
- `created_at`
- `updated_at`

### 6.8 BugHistory

- `id`
- `bug_id`
- `changed_by_id`
- `action`
- `field_name`
- `old_value`
- `new_value`
- `reason`
- `created_at`

### 6.9 CodeScan

- `id`
- `project_id`
- `uploaded_by_id`
- `filename`
- `scan_status`
- `started_at`
- `completed_at`
- `error_message`

### 6.10 CodeScanFinding

- `id`
- `scan_id`
- `tool_name`
- `rule_id`
- `message`
- `line_number`
- `column_number`
- `tool_severity`
- `system_severity`
- `confidence`
- `bug_id`
- `fingerprint`
- `created_at`

The fingerprint supports duplicate prevention across repeated scans.

### 6.11 Notification

- `id`
- `recipient_id`
- `bug_id`
- `scan_id`
- `notification_type`
- `message`
- `is_read`
- `created_at`

### Database relationships

```mermaid
erDiagram
    USER ||--o{ PROJECTMEMBERSHIP : joins
    PROJECT ||--o{ PROJECTMEMBERSHIP : contains
    PROJECT ||--o{ MODULE : contains
    PROJECT ||--o{ BUG : tracks
    MODULE ||--o{ BUG : categorizes
    USER ||--o{ BUG : reports
    USER o|--o{ BUG : assigned_to
    BUG ||--o{ ATTACHMENT : has
    BUG ||--o{ COMMENT : has
    BUG ||--o{ BUGHISTORY : records
    PROJECT ||--o{ CODESCAN : contains
    CODESCAN ||--o{ CODESCANFINDING : produces
    BUG o|--o{ CODESCANFINDING : linked_to
    USER ||--o{ NOTIFICATION : receives
```

The implementation should add appropriate foreign-key constraints, indexes, uniqueness rules, and deletion policies. Historical bug records and audit logs should not disappear because a user account is deactivated.

---

## 7. Proposed Django Application Structure

```text
backend/
├── manage.py
├── config/
│   ├── settings.py
│   ├── urls.py
│   └── wsgi.py
├── accounts/
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── permissions.py
│   └── tests.py
├── projects/
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   └── tests.py
├── bugs/
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── services.py
│   ├── workflow.py
│   └── tests.py
├── code_scans/
│   ├── models.py
│   ├── scanners.py
│   ├── normalizers.py
│   ├── services.py
│   ├── views.py
│   └── tests.py
├── notifications/
│   ├── models.py
│   ├── services.py
│   └── views.py
└── requirements.txt
```

This is a proposed structure. The team can combine or split Django applications based on implementation complexity.

## 8. Proposed React Frontend Structure

```text
frontend/
├── src/
│   ├── api/
│   │   ├── client.js
│   │   ├── auth.js
│   │   ├── projects.js
│   │   ├── bugs.js
│   │   └── scans.js
│   ├── components/
│   │   ├── Navbar.jsx
│   │   ├── Sidebar.jsx
│   │   ├── BugTable.jsx
│   │   ├── BugStatusBadge.jsx
│   │   └── NotificationMenu.jsx
│   ├── pages/
│   │   ├── Welcome.jsx
│   │   ├── Login.jsx
│   │   ├── Dashboard.jsx
│   │   ├── Projects.jsx
│   │   ├── BugList.jsx
│   │   ├── BugDetails.jsx
│   │   ├── CreateBug.jsx
│   │   ├── CodeScan.jsx
│   │   ├── Reports.jsx
│   │   └── UserManagement.jsx
│   ├── routes/
│   │   └── ProtectedRoute.jsx
│   └── App.jsx
└── package.json
```

React route protection improves the user experience, but Django must independently enforce every permission.

---

## 9. Proposed API Endpoints

The application will expose REST endpoints under `/api/v1/`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/login/` | Authenticate a user |
| POST | `/auth/logout/` | End the session |
| GET | `/auth/me/` | Return the current user |
| GET | `/users/` | List authorized users |
| POST | `/users/` | Create a user |
| PATCH | `/users/{id}/` | Edit a user |
| POST | `/users/{id}/deactivate/` | Deactivate an account |
| GET | `/projects/` | List accessible projects |
| POST | `/projects/` | Create a project |
| GET | `/projects/{id}/` | Retrieve project details |
| PATCH | `/projects/{id}/` | Edit a project |
| POST | `/projects/{id}/members/` | Add project members |
| GET | `/bugs/` | Search and filter bugs |
| POST | `/bugs/` | Create a manual bug |
| GET | `/bugs/{id}/` | Retrieve bug details |
| PATCH | `/bugs/{id}/` | Update permitted bug fields |
| POST | `/bugs/{id}/assign/` | Assign or reassign a bug |
| POST | `/bugs/{id}/transition/` | Change bug status |
| GET | `/bugs/{id}/history/` | Retrieve audit history |
| GET | `/bugs/{id}/comments/` | Retrieve comments |
| POST | `/bugs/{id}/comments/` | Add a comment |
| POST | `/code-scans/` | Upload a Python file and start a scan |
| GET | `/code-scans/{id}/` | Retrieve scan status and summary |
| GET | `/code-scans/{id}/findings/` | Retrieve scan findings |
| GET | `/notifications/` | List the current user's notifications |
| POST | `/notifications/{id}/read/` | Mark a notification as read |
| GET | `/reports/summary/` | Retrieve authorized summary metrics |

These endpoints are a proposed API contract. Exact request and response schemas must be defined during implementation.

---

## 10. Testing and Quality Assurance

### 10.1 Authentication and authorization tests

- Valid and invalid login.
- Logout and session invalidation.
- Deactivated account access.
- Role-based permissions.
- Project membership restrictions.
- Unauthorized API requests.

### 10.2 Bug workflow tests

- Create a valid bug.
- Reject incomplete reports.
- Assign and reassign bugs.
- Validate every permitted status transition.
- Verify, close, and reopen bugs.
- Mark bugs as Duplicate or Rejected.
- Confirm history records are generated.

### 10.3 Code scanning tests

Prepare sample Python files containing:

- Undefined variable names.
- Unused imports.
- Syntax errors.
- Common insecure coding patterns.
- Clean, valid Python code.
- Repeated findings across multiple scans.

Verify that the application handles tool failures, missing line numbers, timeouts, invalid files, and duplicate findings.

### 10.4 Integration tests

- React can authenticate through Django.
- Project and bug records persist correctly.
- File attachments are linked to the correct bug.
- Scanner findings create or link to bugs.
- Notifications are generated for relevant events.
- Dashboard totals match the database.

### 10.5 User acceptance tests

Representative users from all five roles should test their assigned workflows and confirm that unauthorized actions are rejected.

---

## 11. Implementation Phases

### Phase 1: Project Setup and Authentication

- Set up React and Django.
- Configure the database.
- Implement the user model and roles.
- Build the welcome and login pages.
- Enforce backend permissions.

### Phase 2: Projects and Bug Reporting

- Implement projects and membership.
- Create modules and bug reports.
- Add file attachments.
- Build bug lists, details, and search.

### Phase 3: Workflow and Collaboration

- Implement assignment and status transitions.
- Add comments and history.
- Implement Duplicate and Rejected decisions.
- Add notifications.

### Phase 4: Automated Code Scanning

- Integrate Pylint, Pyflakes, and Bandit.
- Normalize scanner output.
- Display findings and source locations.
- Generate bug reports from findings.
- Add repeated-scan duplicate prevention.

### Phase 5: Dashboards and Reports

- Build role-specific dashboards.
- Add charts and project summaries.
- Validate report calculations.
- Apply project access restrictions.

### Phase 6: Testing and Final Delivery

- Run functional and security tests.
- Fix identified defects.
- Prepare installation instructions.
- Prepare sample projects and Python files.
- Document system limitations.
- Prepare the final demonstration and viva.

---

## 12. Deliverables

The completed project should include:

1. React.js frontend source code.
2. Django backend source code.
3. Database models and migrations.
4. REST API implementation.
5. User authentication and role-based permissions.
6. Project and bug management modules.
7. Automated Python code scanning integration.
8. Scan findings linked to generated bugs.
9. Dashboards, reports, and notifications.
10. Automated test cases.
11. README with setup and installation instructions.
12. Database configuration and environment variable examples.
13. Sample Python files for code scanning demonstrations.
14. Screenshots or a demonstration of the application's main workflows.
15. Project documentation, including the PRD and known limitations.

---

## 13. Risks and Mitigation

| Risk | Mitigation |
|---|---|
| False-positive scan results | Preserve tool messages and allow authorized review |
| Missed logical errors | Clearly document static analysis limitations |
| Duplicate bugs from repeated scans | Use finding fingerprints and existing bug links |
| Unauthorized project access | Enforce permissions in Django querysets and API endpoints |
| Unsafe uploaded files | Never execute uploads, validate files, and apply resource limits |
| Long-running scans | Apply timeouts and move scans to background workers if needed |
| Inconsistent bug history | Centralize change logging in backend services |
| Incorrect dashboard metrics | Test aggregation queries against known datasets |
| Tool execution failures | Record individual tool errors and report partial scan results clearly |

---

## 14. Success Criteria

The project will be considered successful when:

- All five roles can authenticate and access their permitted features.
- Administrators can manage user accounts.
- Authorized users can create and manage projects.
- Testers can submit and track bug reports.
- Team Leads can assign bugs to Developers.
- Developers can update assigned bugs through the workflow.
- Testers can verify, close, and reopen bugs.
- Comments and change history are recorded.
- Search and filters return correct, authorized results.
- All three Python analysis tools are integrated.
- Scan findings show available line numbers and severity.
- Qualifying scan findings create or link to bug reports with `source_type = auto`.
- Dashboards display correct counts and project summaries.
- Relevant notifications are generated.
- Security and workflow tests pass.
- The system clearly communicates that automated scanning cannot detect every possible bug.

---

## 15. Viva Explanation

**What is the main purpose of this project?**

The project provides a centralized system for managing software bugs and tracking their resolution. It also analyzes uploaded Python source files using static analysis tools and converts detected issues into trackable bug reports.

**How does automated code scanning work?**

The user uploads a Python file. The Django backend passes the source file to Pylint, Pyflakes, and Bandit without executing the file. Their results are normalized, displayed with available source locations, and linked to bug reports.

**Can the scanner find every bug in Python code?**

No. The scanner detects common issues based on static analysis rules. It cannot guarantee detection of every logical error or runtime problem. Some findings may be false positives, and some real issues may be missed.

**Why use three tools?**

Each tool has a different focus. Pylint checks code quality and many programming issues. Pyflakes focuses on common programming errors such as undefined names and unused imports. Bandit checks for selected security-related coding patterns. Combining them provides broader coverage than relying on a single tool.

**Why use React.js and Django?**

React.js provides an interactive, component-based user interface. Django provides authentication, database access, business logic, and server-side permissions. Django REST Framework connects the two through APIs.

**Why is role-based access important?**

Different team members have different responsibilities. Testers verify fixes, Developers resolve assigned bugs, Team Leads manage assignments, Managers monitor progress, and Administrators manage system access.

**What happens when a Tester finds that a fix is unsuccessful?**

The Tester reopens the bug, adds comments or updated reproduction details, and sends it back into the assignment workflow. The Developer can then investigate and submit another fix.

---

## 16. Final Project Definition

The Bug Tracking and Automated Python Code Analysis System is a web-based application built with React.js and Django. It combines role-based project and bug management with automated static analysis of Python files using Pylint, Pyflakes, and Bandit.

Its primary value is bringing bug reporting, assignment, verification, audit history, code scan findings, and project reporting into one application.

The scanner is an assistance tool for developers and testers, not a replacement for testing, code review, or human judgment.