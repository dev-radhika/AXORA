import { createBrowserRouter } from 'react-router-dom';
import { AuthCallbackPage } from '../features/auth/AuthCallbackPage.jsx';
import { CheckEmailPage } from '../features/auth/CheckEmailPage.jsx';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage.jsx';
import { GoogleCompletePage } from '../features/auth/GoogleCompletePage.jsx';
import { LoginPage } from '../features/auth/LoginPage.jsx';
import { ProtectedRoute } from '../features/auth/ProtectedRoute.jsx';
import { RegisterPage } from '../features/auth/RegisterPage.jsx';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage.jsx';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage.jsx';
import { DashboardPage } from '../features/dashboard/DashboardPage.jsx';
import { NotFoundPage } from '../features/errors/NotFoundPage.jsx';
import { LandingPage } from '../features/landing/LandingPage.jsx';
import { ContactPage } from '../features/legal/ContactPage.jsx';
import { PrivacyPage } from '../features/legal/PrivacyPage.jsx';
import { TermsPage } from '../features/legal/TermsPage.jsx';
import { ProjectMatchesPage } from '../features/matching/ProjectMatchesPage.jsx';
import { NotificationsPage } from '../features/notifications/NotificationsPage.jsx';
import { EditProfilePage } from '../features/profile/EditProfilePage.jsx';
import { OnboardingPage } from '../features/profile/OnboardingPage.jsx';
import { PublicProfilePage } from '../features/profile/PublicProfilePage.jsx';
import { ExplorePage } from '../features/projects/ExplorePage.jsx';
import { MyProjectsPage } from '../features/projects/MyProjectsPage.jsx';
import { ProjectDetailPage } from '../features/projects/ProjectDetailPage.jsx';
import { ProjectFormPage } from '../features/projects/ProjectFormPage.jsx';
import { SettingsPage } from '../features/settings/SettingsPage.jsx';
import { MyRequestsPage } from '../features/team/MyRequestsPage.jsx';
import { ProjectRequestsPage } from '../features/team/ProjectRequestsPage.jsx';
import { AppShell } from './AppShell.jsx';

export const routes = [
  // Public routes
  { path: '/', element: <LandingPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/check-email', element: <CheckEmailPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/auth/callback', element: <AuthCallbackPage /> },
  { path: '/auth/google/complete', element: <GoogleCompletePage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/terms', element: <TermsPage /> },
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/contact', element: <ContactPage /> },

  // Authenticated routes
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/onboarding', element: <OnboardingPage /> },
          { path: '/profile/edit', element: <EditProfilePage /> },
          { path: '/users/:userId', element: <PublicProfilePage /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '/projects', element: <ExplorePage /> },
          { path: '/projects/new', element: <ProjectFormPage /> },
          { path: '/projects/:projectId', element: <ProjectDetailPage /> },
          { path: '/projects/:projectId/edit', element: <ProjectFormPage /> },
          { path: '/projects/:projectId/matches', element: <ProjectMatchesPage /> },
          { path: '/projects/:projectId/requests', element: <ProjectRequestsPage /> },
          { path: '/me/projects', element: <MyProjectsPage /> },
          { path: '/me/requests', element: <MyRequestsPage /> },
          { path: '/notifications', element: <NotificationsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

export function createAppRouter() {
  return createBrowserRouter(routes);
}
