import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addProjectMember,
  createProject,
  createProjectModule,
  deleteProjectModule,
  getProject,
  listProjectMembers,
  listProjectModules,
  listProjects,
  removeProjectMember,
  updateProject,
  updateProjectModule,
} from "./projects.js";
import {
  BASE_URL,
  clearCookies,
  jsonResponse,
  mockApi,
} from "../test/apiMocks.js";

const PROJECT = {
  id: 7,
  name: "Bug Tracker",
  description: "Tracks bugs.",
  project_key: "BUG-TRACKER",
  start_date: "2026-01-01",
  end_date: null,
  created_by: 1,
  created_by_username: "admin",
};

const MEMBER = {
  id: 3,
  project: 7,
  user: { id: 2, username: "bob", role: "developer" },
  user_id: 2,
  project_role: "developer",
  project_role_display: "Developer",
};

const MODULE = {
  id: 5,
  project: 7,
  name: "Auth",
  description: "Authentication module.",
  created_by: 1,
  created_by_username: "admin",
};

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
  document.cookie = "csrftoken=api-test-token";
});

afterEach(() => {
  clearCookies();
});

describe("project API client", () => {
  it("lists projects and unwraps the results array", async () => {
    mockApi({
      "GET projects/": jsonResponse({ count: 1, results: [PROJECT] }),
    });

    await expect(listProjects()).resolves.toEqual([PROJECT]);
  });

  it("fetches a single project and unwraps the project envelope", async () => {
    mockApi({
      "GET projects/7/": jsonResponse({ project: PROJECT }),
    });

    await expect(getProject(7)).resolves.toEqual(PROJECT);
  });

  it("creates and updates projects with JSON bodies and CSRF headers", async () => {
    const fetchMock = mockApi({
      "POST projects/": jsonResponse(
        { message: "Project created successfully.", project: PROJECT },
        201,
      ),
      "PATCH projects/7/": jsonResponse({
        message: "Project updated successfully.",
        project: { ...PROJECT, name: "Renamed" },
      }),
    });

    const createPayload = {
      name: "Bug Tracker",
      project_key: "BUG-TRACKER",
      description: "Tracks bugs.",
      start_date: "2026-01-01",
      end_date: null,
    };
    await expect(createProject(createPayload)).resolves.toEqual(PROJECT);

    const postCall = fetchMock.mock.calls.find(
      ([, init]) => init.method === "POST",
    );
    expect(postCall[0]).toBe(`${BASE_URL}/projects/`);
    expect(postCall[1].credentials).toBe("include");
    expect(postCall[1].headers["X-CSRFToken"]).toBe("api-test-token");
    expect(JSON.parse(postCall[1].body)).toEqual(createPayload);

    await expect(updateProject(7, { name: "Renamed" })).resolves.toMatchObject({
      id: 7,
      name: "Renamed",
    });
  });

  it("lists, adds, and removes project members", async () => {
    const fetchMock = mockApi({
      "GET projects/7/members/": jsonResponse({ count: 1, results: [MEMBER] }),
      "POST projects/7/members/": jsonResponse(
        { message: "Project member added successfully.", member: MEMBER },
        201,
      ),
      "DELETE projects/7/members/2/": jsonResponse({
        message: "Project member bob removed successfully.",
      }),
    });

    await expect(listProjectMembers(7)).resolves.toEqual([MEMBER]);
    await expect(
      addProjectMember(7, { user: 2, project_role: "developer" }),
    ).resolves.toEqual(MEMBER);
    await expect(removeProjectMember(7, 2)).resolves.toEqual({
      message: "Project member bob removed successfully.",
    });

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => init.method === "DELETE",
    );
    expect(deleteCall[0]).toBe(`${BASE_URL}/projects/7/members/2/`);
    expect(deleteCall[1].headers["X-CSRFToken"]).toBe("api-test-token");
  });

  it("lists, creates, updates, and deletes project modules", async () => {
    const fetchMock = mockApi({
      "GET projects/7/modules/": jsonResponse({ count: 1, results: [MODULE] }),
      "POST projects/7/modules/": jsonResponse(
        { message: "Module created successfully.", module: MODULE },
        201,
      ),
      "PATCH projects/7/modules/5/": jsonResponse({
        message: "Module updated successfully.",
        module: { ...MODULE, name: "Authentication" },
      }),
      "DELETE projects/7/modules/5/": jsonResponse({
        message: "Module deleted successfully.",
      }),
    });

    await expect(listProjectModules(7)).resolves.toEqual([MODULE]);
    await expect(
      createProjectModule(7, { name: "Auth", description: "Authentication module." }),
    ).resolves.toEqual(MODULE);
    await expect(
      updateProjectModule(7, 5, { name: "Authentication" }),
    ).resolves.toMatchObject({ id: 5, name: "Authentication" });
    await expect(deleteProjectModule(7, 5)).resolves.toEqual({
      message: "Module deleted successfully.",
    });

    const methodsAndUrls = fetchMock.mock.calls.map(([url, init]) => [
      init.method,
      url,
    ]);
    expect(methodsAndUrls).toEqual(
      expect.arrayContaining([
        ["GET", `${BASE_URL}/projects/7/modules/`],
        ["POST", `${BASE_URL}/projects/7/modules/`],
        ["PATCH", `${BASE_URL}/projects/7/modules/5/`],
        ["DELETE", `${BASE_URL}/projects/7/modules/5/`],
      ]),
    );
  });

  it("returns an empty array when a list response has no results", async () => {
    mockApi({
      "GET projects/": jsonResponse({ count: 0, results: [] }),
    });

    await expect(listProjects()).resolves.toEqual([]);
  });
});
