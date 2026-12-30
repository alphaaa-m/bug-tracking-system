/**
 * Role definitions shared by navigation, protected routes, placeholders and
 * administrator user management. These mirror the backend Role choices.
 */

export const ROLE_DEFINITIONS = [
  {
    value: "tester",
    label: "Tester",
    dashboardPath: "/dashboard/tester",
    description:
      "Testers report bugs, track their progress, verify fixes, and close or reopen issues.",
    nav: [
      { label: "Dashboard", to: "/dashboard/tester", end: true },
      { label: "Projects", to: "/projects" },
      { label: "Bugs", to: "/bugs" },
      { label: "Report Bug", to: "/bugs/new" },
      { label: "Verify Fixes", planned: true },
    ],
    focus: [
      {
        title: "Report Bugs",
        description: "Submit detailed bug reports with reproduction steps and attachments.",
      },
      {
        title: "Verify Fixes",
        description: "Confirm developer fixes, close resolved bugs, or reopen unsuccessful fixes.",
      },
      {
        title: "Track Reported Issues",
        description: "Follow the status and assignment of bugs you reported.",
      },
    ],
  },
  {
    value: "developer",
    label: "Developer",
    dashboardPath: "/dashboard/developer",
    description:
      "Developers review assigned bugs, update their progress, and submit fixes for verification.",
    nav: [
      { label: "Dashboard", to: "/dashboard/developer", end: true },
      { label: "Projects", to: "/projects" },
      { label: "Bugs", to: "/bugs" },
      { label: "Report Bug", to: "/bugs/new" },
      { label: "Assigned Bugs", planned: true },
      { label: "In Progress", planned: true },
    ],
    focus: [
      {
        title: "Assigned Bugs",
        description: "Review bugs assigned to you, including reproduction steps and attachments.",
      },
      {
        title: "In Progress Work",
        description: "Track the bugs you are actively investigating and resolving.",
      },
      {
        title: "Submit Fixes",
        description: "Mark assigned bugs as fixed and hand them back to testers for verification.",
      },
    ],
  },
  {
    value: "team_lead",
    label: "Team Lead",
    dashboardPath: "/dashboard/team-lead",
    description:
      "Team Leads triage bugs, assign developers, monitor workload, and manage bug outcomes.",
    nav: [
      { label: "Dashboard", to: "/dashboard/team-lead", end: true },
      { label: "Projects", to: "/projects" },
      { label: "Bugs", to: "/bugs" },
      { label: "Report Bug", to: "/bugs/new" },
      { label: "Bug Triage", planned: true },
      { label: "Team Workload", planned: true },
    ],
    focus: [
      {
        title: "Bug Triage & Assignment",
        description: "Assign or reassign bugs to developers and manage triage decisions.",
      },
      {
        title: "Team Workload",
        description: "Monitor unassigned bugs and the workload across developers.",
      },
      {
        title: "Critical Issues",
        description: "Review critical bugs and issues that need immediate attention.",
      },
    ],
  },
  {
    value: "manager",
    label: "Manager",
    dashboardPath: "/dashboard/manager",
    description:
      "Managers monitor project progress, bug trends, and team performance through reports.",
    nav: [
      { label: "Dashboard", to: "/dashboard/manager", end: true },
      { label: "Projects", to: "/projects" },
      { label: "Bugs", to: "/bugs" },
      { label: "Project Reports", planned: true },
      { label: "Progress Overview", planned: true },
    ],
    focus: [
      {
        title: "Project Progress",
        description: "View bug closure progress and overall project health for authorized projects.",
      },
      {
        title: "Bug Reports",
        description: "Review bug counts by status, severity, and assigned developer.",
      },
      {
        title: "Team Performance",
        description: "Track team workload, resolution trends, and critical issues.",
      },
    ],
  },
  {
    value: "administrator",
    label: "Administrator",
    dashboardPath: "/dashboard/administrator",
    description:
      "Administrators manage user accounts and roles and have system-wide access.",
    nav: [
      { label: "Dashboard", to: "/dashboard/administrator", end: true },
      { label: "Projects", to: "/projects" },
      { label: "Bugs", to: "/bugs" },
      { label: "Report Bug", to: "/bugs/new" },
      { label: "User Management", to: "/admin/users", end: true },
      { label: "System Settings", planned: true },
    ],
    focus: [
      {
        title: "User & Role Management",
        description: "Create accounts, assign roles, and activate or deactivate users.",
      },
      {
        title: "Access Control",
        description: "Administer the five system roles and enforce account security.",
      },
      {
        title: "System Overview",
        description: "Review system-wide project, bug, scan, and user summaries in later phases.",
      },
    ],
  },
];

export const ROLES = Object.fromEntries(ROLE_DEFINITIONS.map((role) => [role.value, role]));

export const ROLE_OPTIONS = ROLE_DEFINITIONS.map((role) => ({
  value: role.value,
  label: role.label,
}));

export function getRoleDefinition(role) {
  return ROLES[role] || null;
}

export function getRoleLabel(role) {
  return ROLES[role]?.label || role || "Unknown";
}

export function getDashboardPath(role) {
  return ROLES[role]?.dashboardPath || "/dashboard";
}

export const PROJECT_ROLE_OPTIONS = [
  { value: "member", label: "Member" },
  { value: "tester", label: "Tester" },
  { value: "developer", label: "Developer" },
  { value: "team_lead", label: "Team Lead" },
  { value: "manager", label: "Manager" },
];

export function getProjectRoleLabel(value) {
  return (
    PROJECT_ROLE_OPTIONS.find((option) => option.value === value)?.label ||
    value ||
    "Member"
  );
}

export function isAdministrator(user) {
  return user?.role === "administrator";
}

export const BUG_REPORTING_ROLES = [
  "tester",
  "developer",
  "team_lead",
  "administrator",
];

export function canReportBugs(user) {
  return Boolean(user && BUG_REPORTING_ROLES.includes(user.role));
}
