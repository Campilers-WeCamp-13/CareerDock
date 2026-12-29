import InterviewDetailPage from '../features/interviews/pages/InterviewDetailPage';
import { Navigate, Route, Routes } from 'react-router-dom';
import InterviewManagementPage from '../features/interviews/pages/InterviewManagementPage';
import DashboardLayout from '../shared/layouts/DashboardLayout';
import ApplicationDetailPage from '../features/applications/pages/ApplicationDetailPage';
import ApplicationsPage from '../features/applications/pages/ApplicationsPage';
import FollowUpManagementPage from '../features/follow-ups/pages/FollowUpManagementPage';
import FollowUpDetailPage from '../features/follow-ups/pages/FollowUpDetailPage';
import JobSearchInsightsPage from '../features/insights/pages/JobSearchInsightsPage';

import UserSettingsPage from '../features/settings/pages/UserSettingsPage';
import MyWorkspacePage from '../features/workspace/pages/MyWorkspacePage';

import AuthLayout from '../features/auth/layouts/AuthLayout';
import RegistrationPage from '../features/auth/pages/RegistrationPage';
import LoginPage from '../features/auth/pages/LoginPage';
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage';

import ProtectedRoute from '../features/auth/components/ProtectedRoute';
import GuestRoute from '../features/auth/components/GuestRoute';
import { DEFAULT_AUTHENTICATED_ROUTE } from '../features/auth/utils/postLoginRoute';

export default function AppRouter() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route
            path="/login"
            element={<LoginPage />}
          />

          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          <Route
            path="/register"
            element={<RegistrationPage />}
          />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/workspace" element={<MyWorkspacePage />} />
          <Route
            path="/applications"
            element={<ApplicationsPage />}
          />

          <Route
            path="/board"
            element={<ApplicationsPage board />}
          />
          <Route
            path="/interviews"
            element={<InterviewManagementPage />}
          />
          <Route
            path="/interviews/:id"
            element={<InterviewDetailPage />}
          />

          <Route
            path="/insights"
            element={<JobSearchInsightsPage />}
          />

          <Route path="/settings" element={<UserSettingsPage />} />

          <Route
            path="/follow-ups"
            element={<FollowUpManagementPage />}
          />
          <Route
            path="/follow-ups/:id"
            element={<FollowUpDetailPage />}
          />

          <Route
            path="/applications/:id"
            element={<ApplicationDetailPage />}
          />
        </Route>
      </Route>

      <Route
        path="*"
        element={<Navigate to={DEFAULT_AUTHENTICATED_ROUTE} replace />}
      />
    </Routes>
  );
}
