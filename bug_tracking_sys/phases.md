# Bug Tracking and Automated Python Code Analysis System
## Phased Development Management Plan

**Frontend:** React.js  
**Backend:** Python Django + Django REST Framework  
**Database:** PostgreSQL (recommended)  
**Code Analysis Tools:** Pylint, Pyflakes, Bandit

---

## 1. Development Strategy

The project will be developed incrementally in nine phases. Each phase will build on the previous phase, extending the same codebase and database.

Every phase must:
- Deliver working functionality.
- Include frontend and backend integration where applicable.
- Pass its acceptance tests.
- Preserve existing functionality.
- Be committed to Git before starting the next phase.

**Development rule:** Do not proceed to the next phase until the current phase's acceptance criteria have been met.

---

## 2. Phase 1: Project Foundation

### Objective
Set up the development environment and establish communication between React, Django, and the database.

### Backend Tasks
- [x] Create the Django project.
- [x] Configure Django REST Framework.
- [x] Configure database connectivity.
- [x] Set up environment variables.
- [x] Configure CORS for the React development server.
- [x] Create a health-check API endpoint.
- [x] Configure basic error handling.

### Frontend Tasks
- [x] Create the React application.
- [x] Configure frontend routing.
- [x] Create the initial application layout.
- [x] Set up a reusable API client.
- [x] Create a basic home page.
- [x] Display the backend connection status.

### Deliverables
- Working React frontend.
- Working Django backend.
- Successful database connection.
- Successful frontend-to-backend API request.

### Acceptance Criteria
- [x] React starts without errors.
- [x] Django starts without errors.
- [x] Django connects to the database.
- [x] React successfully calls the health-check endpoint.
- [x] Environment-specific settings are not hardcoded into source code.

---

## 3. Phase 2: Authentication and Role-Based Access

### Objective
Implement secure authentication, five user roles, and backend permissions.

### Supported Roles
1. Tester
2. Developer
3. Team Lead
4. Manager
5. Administrator

### Backend Tasks
- [ ] Create a custom Django user model.
- [ ] Implement the five user roles.
- [ ] Implement login and logout endpoints.
- [ ] Implement a current-user endpoint.
- [ ] Configure authentication.
- [ ] Create role-based permission classes.
- [ ] Implement user creation and editing.
- [ ] Implement account activation and deactivation.
- [ ] Restrict user management to Administrators.
- [ ] Prevent unauthorized role changes.

### Frontend Tasks
- [ ] Create the welcome page.
- [ ] Create the login form.
- [ ] Implement logout functionality.
- [ ] Create protected routes.
- [ ] Display role-specific navigation.
- [ ] Create the Administrator user management page.
- [ ] Display course name, instructor name, and group members on the welcome page.

### Deliverables
- Working login and logout.
- Five user roles.
- User management interface.
- Backend authorization.

### Acceptance Criteria
- [ ] Valid users can log in.
- [ ] Invalid credentials are rejected.
- [ ] Deactivated users cannot log in.
- [ ] Users can access only their permitted features.
- [ ] Unauthorized API requests are rejected.
- [ ] Administrators can manage user accounts.
- [ ] Passwords are securely hashed.

---

## 4. Phase 3: Project and Module Management

### Objective
Implement projects, project membership, and modules that organize bugs.

### Backend Tasks
- [ ] Create the Project model.
- [ ] Create the ProjectMembership model.
- [ ] Create the Module model.
- [ ] Implement project creation.
- [ ] Implement project editing.
- [ ] Implement project member management.
- [ ] Implement module creation and editing.
- [ ] Enforce project-level access permissions.
- [ ] Add project listing and detail endpoints.

### Frontend Tasks
- [ ] Create the project list page.
- [ ] Create the project creation form.
- [ ] Create the project editing form.
- [ ] Create the project details page.
- [ ] Implement member management.
- [ ] Implement module management.
- [ ] Display project members and modules.

### Deliverables
- Project management module.
- Project membership management.
- Module management.

### Acceptance Criteria
- [ ] Authorized users can create and edit projects.
- [ ] Project keys are unique.
- [ ] Members can be added to and removed from projects.
- [ ] Projects can contain multiple modules.
- [ ] Users cannot access unauthorized projects.
- [ ] Project data persists in the database.

---

## 5. Phase 4: Core Bug Reporting and Search

### Objective
Implement manual bug reporting, attachments, duplicate suggestions, and search.

### Backend Tasks
- [ ] Create the Bug model.
- [ ] Create the Attachment model.
- [ ] Implement manual bug creation.
- [ ] Implement permitted bug editing.
- [ ] Generate unique bug IDs.
- [ ] Add title and description fields.
- [ ] Add reproduction steps.
- [ ] Add expected and actual results.
- [ ] Add severity and priority fields.
- [ ] Add module and environment fields.
- [ ] Add reporter and assignee fields.
- [ ] Add project association.
- [ ] Implement secure file uploads.
- [ ] Implement keyword search.
- [ ] Implement filtering and sorting.
- [ ] Implement pagination.
- [ ] Implement preliminary duplicate detection.

### Frontend Tasks
- [ ] Create the bug reporting form.
- [ ] Create the bug list page.
- [ ] Create the bug details page.
- [ ] Display severity, priority, and status.
- [ ] Implement attachment uploads.
- [ ] Display uploaded attachments.
- [ ] Implement keyword search.
- [ ] Add status, severity, assignee, date, module, and project filters.
- [ ] Display possible duplicate bugs before submission.

### Deliverables
- Manual bug reporting.
- Bug listing and details.
- Attachment handling.
- Search and filtering.

### Acceptance Criteria
- [ ] Authorized users can submit valid bug reports.
- [ ] Required fields are validated.
- [ ] Each bug receives a unique ID.
- [ ] Attachments are validated and stored securely.
- [ ] Search and filters return correct results.
- [ ] Users cannot access bugs from unauthorized projects.
- [ ] Potential duplicates are suggested without automatically rejecting reports.

---

## 6. Phase 5: Assignment and Bug Lifecycle

### Objective
Implement bug assignment, status transitions, and the complete bug resolution workflow.

### Supported Statuses
- New
- Assigned
- In Progress
- Fixed
- Verified
- Closed
- Reopened
- Duplicate
- Rejected

### Backend Tasks
- [ ] Implement bug assignment.
- [ ] Implement reassignment.
- [ ] Create a centralized workflow service.
- [ ] Define valid status transitions.
- [ ] Enforce role-based workflow permissions.
- [ ] Implement Duplicate handling.
- [ ] Implement Rejected handling.
- [ ] Implement Tester verification.
- [ ] Implement closure and reopening.
- [ ] Require reasons for Duplicate and Rejected decisions.
- [ ] Record the responsible user for each action.

### Frontend Tasks
- [ ] Add assignment controls for Team Leads.
- [ ] Display assigned bugs to Developers.
- [ ] Add status update controls.
- [ ] Create the Tester verification interface.
- [ ] Add the Fix and Verify workflow.
- [ ] Add Close and Reopen actions.
- [ ] Add Duplicate and Reject actions.
- [ ] Display validation errors for invalid transitions.

### Expected Workflow

New → Assigned → In Progress → Fixed → Verified → Closed

If verification fails:

Fixed → Reopened → Assigned → In Progress

A Team Lead may also mark a bug as Duplicate or Rejected when appropriate.

### Deliverables
- Bug assignment and reassignment.
- Role-based status transitions.
- Verification and closure workflow.
- Duplicate and rejection handling.

### Acceptance Criteria
- [ ] Team Leads can assign bugs to Developers.
- [ ] Developers can update their assigned bugs.
- [ ] Developers cannot close bugs through the ordinary workflow.
- [ ] Testers can verify fixes.
- [ ] Testers can close verified bugs.
- [ ] Testers can reopen unsuccessful fixes.
- [ ] Invalid status transitions are rejected by Django.
- [ ] All workflow actions are authorized on the backend.

---

## 7. Phase 6: Comments and Audit History

### Objective
Add communication and a complete history of bug-related changes.

### Backend Tasks
- [ ] Create the Comment model.
- [ ] Create the BugHistory model.
- [ ] Implement comment creation.
- [ ] Implement comment retrieval.
- [ ] Record bug creation.
- [ ] Record field changes.
- [ ] Record assignment and reassignment.
- [ ] Record status transitions.
- [ ] Record Duplicate and Rejected decisions.
- [ ] Store previous and new values.
- [ ] Store the responsible user and timestamp.
- [ ] Prevent history modification through normal application endpoints.

### Frontend Tasks
- [ ] Add a comments section to bug details.
- [ ] Display comments chronologically.
- [ ] Add a comment form.
- [ ] Create a history timeline.
- [ ] Display the user responsible for each change.
- [ ] Display old and new values for important changes.
- [ ] Display timestamps for comments and history entries.

### Deliverables
- Bug comments.
- Complete bug history.
- Audit timeline.

### Acceptance Criteria
- [ ] Authorized users can comment on bugs.
- [ ] Comments display their author and timestamp.
- [ ] Important changes generate history records.
- [ ] History records contain old and new values where applicable.
- [ ] History entries cannot be edited or deleted through ordinary application endpoints.
- [ ] Users cannot access comments or history for unauthorized bugs.

---

## 8. Phase 7: Automated Python Code Scanning

### Objective
Integrate Pylint, Pyflakes, and Bandit to detect common Python code issues and generate bug reports automatically.

### Backend Tasks
- [ ] Create the CodeScan model.
- [ ] Create the CodeScanFinding model.
- [ ] Implement Python file uploads.
- [ ] Validate file type and size.
- [ ] Integrate Pylint.
- [ ] Integrate Pyflakes.
- [ ] Integrate Bandit.
- [ ] Parse each tool's output.
- [ ] Normalize findings into a common format.
- [ ] Store tool names and rule IDs.
- [ ] Store messages and available line numbers.
- [ ] Map tool severity to system severity.
- [ ] Generate automatic bug reports.
- [ ] Set `source_type = auto` for generated bugs.
- [ ] Link each finding to its generated bug.
- [ ] Implement duplicate prevention across repeated scans.
- [ ] Handle timeouts and tool failures.
- [ ] Ensure uploaded Python files are never executed.

### Frontend Tasks
- [ ] Create the Code Scan page.
- [ ] Allow project selection.
- [ ] Add Python file upload.
- [ ] Display scan progress and status.
- [ ] Display findings in a table.
- [ ] Show the tool name and rule ID.
- [ ] Show severity and line number.
- [ ] Link findings to generated bugs.
- [ ] Display scan errors and completion summaries.

### Automatic Bug Fields
- Title
- Description
- Project
- Module, when identifiable
- Severity
- Priority
- Source type
- Scan ID
- Filename
- Line number
- Tool name
- Rule ID

### Duplicate Prevention
Use a finding fingerprint based on project, file path, tool, rule ID, and normalized finding location. Repeated findings should link to existing bugs where appropriate rather than creating unnecessary duplicates.

### Deliverables
- Python code upload.
- Static analysis integration.
- Scan result display.
- Automatic bug generation.
- Duplicate finding prevention.

### Acceptance Criteria
- [ ] Valid Python files can be uploaded.
- [ ] Pylint, Pyflakes, and Bandit run successfully.
- [ ] Findings show messages, tools, and available line numbers.
- [ ] Severity is mapped consistently.
- [ ] Each qualifying finding creates or links to a bug.
- [ ] Generated bugs use `source_type = auto`.
- [ ] Repeated scans do not unnecessarily create duplicate bugs.
- [ ] Invalid files and scan failures produce clear error messages.
- [ ] Uploaded source files are never executed.

### Important Limitation
The scanner detects common issues using static analysis. It cannot guarantee detection of every logical error, runtime failure, or security vulnerability. Results may include false positives and missed issues. This limitation must be documented and explained during the viva.

---

## 9. Phase 8: Dashboards and Reports

### Objective
Provide role-specific dashboards and project progress reports.

### Backend Tasks
- [ ] Create dashboard summary endpoints.
- [ ] Calculate total bug counts.
- [ ] Calculate open and closed bug counts.
- [ ] Calculate critical bug counts.
- [ ] Aggregate bugs by status.
- [ ] Aggregate bugs by severity.
- [ ] Aggregate bugs by developer.
- [ ] Calculate bug trends over time.
- [ ] Calculate project progress.
- [ ] Add date and project filters.
- [ ] Include code scan summaries.
- [ ] Enforce report access permissions.

### Frontend Tasks
- [ ] Create the dashboard layout.
- [ ] Add summary cards.
- [ ] Add status charts.
- [ ] Add severity charts.
- [ ] Add developer workload charts.
- [ ] Display project progress.
- [ ] Display recent bug activity.
- [ ] Display code scan summaries.
- [ ] Add project and date filters.
- [ ] Display role-specific dashboard information.

### Role-Specific Views

**Tester**
- Reported bugs.
- Bugs awaiting verification.
- Reopened bugs.

**Developer**
- Assigned bugs.
- Bugs in progress.
- Fixed bugs awaiting verification.

**Team Lead**
- Unassigned bugs.
- Team workload.
- Critical bugs.
- Bugs requiring triage.

**Manager**
- Project progress.
- Open and closed bugs.
- Critical issue counts.
- Team workload and trends.

**Administrator**
- System-wide project summaries.
- User counts by role.
- Active and deactivated accounts.
- Overall bug and scan statistics.

### Project Progress Formula

Project progress (%) = Closed bugs / Total bugs × 100

This measures bug closure progress, not overall software completion. When a project has no bugs, display an appropriate empty state instead of dividing by zero.

### Deliverables
- Role-specific dashboards.
- Bug statistics.
- Developer workload reports.
- Project progress overview.
- Code scan summaries.

### Acceptance Criteria
- [ ] Dashboard metrics match database records.
- [ ] Charts display correct values.
- [ ] Filters update relevant summaries.
- [ ] Users can view only authorized project reports.
- [ ] Projects with no bugs display a valid empty state.

---

## 10. Phase 9: Notifications and Final Integration

### Objective
Implement notifications, integrate all modules, and prepare the application for final demonstration.

### Backend Tasks
- [ ] Create the Notification model.
- [ ] Implement notification generation.
- [ ] Notify Developers when bugs are assigned or reassigned.
- [ ] Notify relevant users when bug statuses change.
- [ ] Notify users about new comments.
- [ ] Notify Testers when fixes are ready for verification.
- [ ] Notify users when bugs are reopened.
- [ ] Notify users about code scan completion or failure.
- [ ] Implement read and unread states.
- [ ] Restrict notifications to their recipients.
- [ ] Review API validation and error handling.
- [ ] Run integration and security tests.

### Frontend Tasks
- [ ] Add the notification menu.
- [ ] Display unread notification counts.
- [ ] Display notification messages and timestamps.
- [ ] Link notifications to related bugs or scans.
- [ ] Add mark-as-read functionality.
- [ ] Improve loading and error states.
- [ ] Refine navigation and page layouts.
- [ ] Verify the welcome page and authentication flow.

### Final Testing
- [ ] Test all five user roles.
- [ ] Test project-level permissions.
- [ ] Test the complete bug lifecycle.
- [ ] Test comments and audit history.
- [ ] Test file upload restrictions.
- [ ] Test all three code analysis tools.
- [ ] Test repeated scans and duplicate prevention.
- [ ] Test notification generation.
- [ ] Verify dashboard calculations.
- [ ] Test unauthorized API requests.
- [ ] Verify installation instructions.
- [ ] Prepare sample projects and Python files.
- [ ] Prepare the final demonstration and viva material.

### Deliverables
- Complete integrated application.
- Working notification system.
- Tested frontend and backend.
- Installation documentation.
- Sample test files.
- Final demonstration materials.

### Acceptance Criteria
- [ ] All required modules work together.
- [ ] Notifications are generated for configured events.
- [ ] Existing features continue to work.
- [ ] Critical tests pass.
- [ ] Security restrictions are enforced.
- [ ] The application can be installed and run using the documentation.

---

## 11. Development Dependencies

The recommended development order is:

1. Project Foundation
2. Authentication and Roles
3. Project and Module Management
4. Core Bug Reporting and Search
5. Assignment and Bug Lifecycle
6. Comments and Audit History
7. Automated Python Code Scanning
8. Dashboards and Reports
9. Notifications and Final Integration

Each phase extends the same application. The database, existing models, API endpoints, and frontend components must be preserved and extended rather than rebuilt.

---

## 12. Development Rules

1. **One shared codebase:** All phases extend the existing React and Django projects.
2. **Database migrations:** Add or modify database structures through Django migrations.
3. **Acceptance gates:** Complete and test each phase before moving forward.
4. **Regression testing:** Verify that existing features still work after changes.
5. **Stable API contracts:** Define endpoint paths, request fields, response formats, and errors before frontend integration.
6. **Version control:** Use Git branches and pull requests for development and integration.
7. **Backend security:** Enforce authentication, permissions, validation, and workflow rules in Django.
8. **Incremental complexity:** Start with simple implementations and introduce background workers or additional infrastructure only when needed.
9. **Documentation:** Update setup instructions and technical documentation as the application grows.
10. **Working application:** Keep the application runnable at the end of every phase.

---

## 13. Overall Project Completion Criteria

The project is complete when:

- [ ] All five roles can log in and access their permitted features.
- [ ] Administrators can manage users and roles.
- [ ] Authorized users can manage projects, members, and modules.
- [ ] Testers can report and track bugs.
- [ ] Team Leads can assign bugs to Developers.
- [ ] Developers can update assigned bugs.
- [ ] Testers can verify, close, and reopen bugs.
- [ ] Comments and audit history are recorded.
- [ ] Search and filters work correctly.
- [ ] Pylint, Pyflakes, and Bandit are integrated.
- [ ] Scan findings are linked to automatically generated bugs.
- [ ] Automatic bugs use `source_type = auto`.
- [ ] Duplicate findings are handled appropriately.
- [ ] Dashboards display correct project and bug statistics.
- [ ] Notifications work for configured events.
- [ ] Security and integration tests pass.
- [ ] Installation and usage documentation is complete.
- [ ] The limitations of static code analysis are documented and explained in the viva.