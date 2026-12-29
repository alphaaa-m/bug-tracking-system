import { apiClient } from "./client.js";

/**
 * Project, project member, and module API calls (Phase 3).
 * Django enforces project-level authorization independently on every endpoint.
 */

export async function listProjects() {
  const data = await apiClient.get("projects/");
  return data?.results || [];
}

export async function getProject(projectId) {
  const data = await apiClient.get(`projects/${projectId}/`);
  return data?.project || data;
}

export async function createProject(payload) {
  const data = await apiClient.post("projects/", payload);
  return data?.project || data;
}

export async function updateProject(projectId, payload) {
  const data = await apiClient.patch(`projects/${projectId}/`, payload);
  return data?.project || data;
}

export async function listProjectMembers(projectId) {
  const data = await apiClient.get(`projects/${projectId}/members/`);
  return data?.results || [];
}

export async function addProjectMember(projectId, payload) {
  const data = await apiClient.post(`projects/${projectId}/members/`, payload);
  return data?.member || data;
}

export async function removeProjectMember(projectId, userId) {
  return apiClient.delete(`projects/${projectId}/members/${userId}/`);
}

export async function listProjectModules(projectId) {
  const data = await apiClient.get(`projects/${projectId}/modules/`);
  return data?.results || [];
}

export async function createProjectModule(projectId, payload) {
  const data = await apiClient.post(`projects/${projectId}/modules/`, payload);
  return data?.module || data;
}

export async function updateProjectModule(projectId, moduleId, payload) {
  const data = await apiClient.patch(
    `projects/${projectId}/modules/${moduleId}/`,
    payload,
  );
  return data?.module || data;
}

export async function deleteProjectModule(projectId, moduleId) {
  return apiClient.delete(`projects/${projectId}/modules/${moduleId}/`);
}
