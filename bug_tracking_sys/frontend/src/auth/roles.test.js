import { describe, expect, it } from "vitest";

import {
  ROLE_DEFINITIONS,
  ROLE_OPTIONS,
  getDashboardPath,
  getRoleDefinition,
  getRoleLabel,
  isAdministrator,
} from "./roles.js";

describe("role definitions", () => {
  it("defines exactly the five required roles and dashboard routes", () => {
    expect(ROLE_DEFINITIONS.map((role) => role.value)).toEqual([
      "tester",
      "developer",
      "team_lead",
      "manager",
      "administrator",
    ]);
    expect(ROLE_DEFINITIONS.map((role) => role.label)).toEqual([
      "Tester",
      "Developer",
      "Team Lead",
      "Manager",
      "Administrator",
    ]);
    expect(ROLE_DEFINITIONS.map((role) => role.dashboardPath)).toEqual([
      "/dashboard/tester",
      "/dashboard/developer",
      "/dashboard/team-lead",
      "/dashboard/manager",
      "/dashboard/administrator",
    ]);
  });

  it("gives the administrator navigation access to user management", () => {
    const adminNav = getRoleDefinition("administrator").nav;
    expect(adminNav).toContainEqual({
      label: "User Management",
      to: "/admin/users",
      end: true,
    });
    for (const definition of ROLE_DEFINITIONS) {
      if (definition.value !== "administrator") {
        expect(definition.nav.some((item) => item.to === "/admin/users")).toBe(false);
      }
      expect(definition.nav[0]).toMatchObject({
        label: "Dashboard",
        to: definition.dashboardPath,
      });
    }
  });

  it("exposes role options for admin user management forms", () => {
    expect(ROLE_OPTIONS).toEqual([
      { value: "tester", label: "Tester" },
      { value: "developer", label: "Developer" },
      { value: "team_lead", label: "Team Lead" },
      { value: "manager", label: "Manager" },
      { value: "administrator", label: "Administrator" },
    ]);
  });

  it("provides safe fallbacks and administrator detection helpers", () => {
    expect(getRoleDefinition("unknown")).toBeNull();
    expect(getRoleLabel("developer")).toBe("Developer");
    expect(getRoleLabel("unknown")).toBe("unknown");
    expect(getRoleLabel(null)).toBe("Unknown");
    expect(getDashboardPath("team_lead")).toBe("/dashboard/team-lead");
    expect(getDashboardPath("unknown")).toBe("/dashboard");
    expect(isAdministrator({ role: "administrator" })).toBe(true);
    expect(isAdministrator({ role: "manager" })).toBe(false);
    expect(isAdministrator(null)).toBe(false);
  });
});
