import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider, useAuth } from "./auth/AuthContext.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
import { ROLE_DEFINITIONS, getDashboardPath } from "./auth/roles.js";
import Layout from "./components/Layout.jsx";
import BugDetailsPage from "./pages/BugDetailsPage.jsx";
import BugFormPage from "./pages/BugFormPage.jsx";
import BugListPage from "./pages/BugListPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import ProjectDetailsPage from "./pages/ProjectDetailsPage.jsx";
import ProjectFormPage from "./pages/ProjectFormPage.jsx";
import ProjectsPage from "./pages/ProjectsPage.jsx";
import UserManagementPage from "./pages/UserManagementPage.jsx";

function DashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={getDashboardPath(user?.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route
            path="dashboard"
            element={
              <ProtectedRoute>
                <DashboardRedirect />
              </ProtectedRoute>
            }
          />
          {ROLE_DEFINITIONS.map((roleDefinition) => (
            <Route
              key={roleDefinition.value}
              path={roleDefinition.dashboardPath.replace(/^\//, "")}
              element={
                <ProtectedRoute allowedRoles={[roleDefinition.value]}>
                  <DashboardPage roleDefinition={roleDefinition} />
                </ProtectedRoute>
              }
            />
          ))}
          <Route
            path="admin/users"
            element={
              <ProtectedRoute allowedRoles={["administrator"]}>
                <UserManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="projects"
            element={
              <ProtectedRoute>
                <ProjectsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="projects/new"
            element={
              <ProtectedRoute allowedRoles={["administrator"]}>
                <ProjectFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="projects/:projectId"
            element={
              <ProtectedRoute>
                <ProjectDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="projects/:projectId/edit"
            element={
              <ProtectedRoute allowedRoles={["administrator"]}>
                <ProjectFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="bugs"
            element={
              <ProtectedRoute>
                <BugListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="bugs/new"
            element={
              <ProtectedRoute
                allowedRoles={["tester", "developer", "team_lead", "administrator"]}
              >
                <BugFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="bugs/:bugId"
            element={
              <ProtectedRoute>
                <BugDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
