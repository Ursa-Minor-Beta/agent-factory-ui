import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, useParams } from 'react-router-dom';
import { Center, Loader } from '@mantine/core';
import { Layout } from './layout/Layout';
import { ProtectedRoute } from './layout/ProtectedRoute';
import { PublicRoute } from './layout/PublicRoute';
import { routes } from './config/routes';

// Lazy load pages
const LoginPage = lazy(() => import('./pages/Login').then(m => ({ default: m.LoginPage })));
const AgentsPage = lazy(() => import('./pages/Agents').then(m => ({ default: m.AgentsPage })));
const ChatPage = lazy(() => import('./pages/Chat/Chat').then(m => ({ default: m.ChatPage })));
const ProvidersPage = lazy(() => import('./pages/Providers').then(m => ({ default: m.ProvidersPage })));
const SecretsPage = lazy(() => import('./pages/Secrets').then(m => ({ default: m.SecretsPage })));
const VariablesPage = lazy(() => import('./pages/Variables').then(m => ({ default: m.VariablesPage })));
const WebhooksPage = lazy(() => import('./pages/Webhooks').then(m => ({ default: m.WebhooksPage })));
const FilesPage = lazy(() => import('./pages/Files').then(m => ({ default: m.FilesPage })));
const RunsPage = lazy(() => import('./pages/Runs/index').then(m => ({ default: m.RunsPage })));
const SchedulesPage = lazy(() => import('./pages/Schedules').then(m => ({ default: m.SchedulesPage })));
const SessionsPage = lazy(() => import('./pages/Sessions/index').then(m => ({ default: m.SessionsPage })));
const SystemSettings = lazy(() => import('./pages/Settings').then(m => ({ default: m.SystemSettings })));
const UsersSettings = lazy(() => import('./pages/Settings').then(m => ({ default: m.UsersSettings })));
const ApiKeysSettings = lazy(() => import('./pages/Settings').then(m => ({ default: m.ApiKeysSettings })));
const CollectionsPage = lazy(() => import('./pages/Collections').then(m => ({ default: m.CollectionsPage })));
const CollectionRecordsPage = lazy(() => import('./pages/Collections').then(m => ({ default: m.CollectionRecordsPage })));
const AgentEditorPage = lazy(() => import('./pages/AgentEditor').then(m => ({ default: m.AgentEditorPage })));
const NotFoundPage = lazy(() => import('./pages/NotFound').then(m => ({ default: m.NotFoundPage })));
const ErrorPage = lazy(() => import('./pages/ErrorPage').then(m => ({ default: m.ErrorPage })));
const WorkspacesPage = lazy(() => import('./pages/Workspaces/Workspaces').then(m => ({ default: m.WorkspacesPage })));
const WorkspaceDetailPage = lazy(() => import('./pages/Workspaces/WorkspaceDetailPage').then(m => ({ default: m.WorkspaceDetailPage })));

const LegacyChatRedirect = () => {
  const { agentId, sessionId } = useParams();
  return <Navigate to={routes.agentChat(agentId!, sessionId)} replace />;
};

const PageLoader = () => (
  <Center style={{ height: '100%', minHeight: 400 }}>
    <Loader />
  </Center>
);

export const router = createBrowserRouter([
  {
    path: '/login',
    element: (
      <PublicRoute>
        <Suspense fallback={<PageLoader />}>
          <LoginPage />
        </Suspense>
      </PublicRoute>
    ),
    errorElement: (
      <Suspense fallback={<PageLoader />}>
        <ErrorPage />
      </Suspense>
    ),
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <Layout />
      </ProtectedRoute>
    ),
    errorElement: (
      <Suspense fallback={<PageLoader />}>
        <ErrorPage />
      </Suspense>
    ),
    children: [
      {
        index: true,
        element: <Navigate to={routes.agents()} replace />,
      },
      {
        path: 'agents',
        element: <AgentsPage />,
      },
      {
        // Old chat links
        path: 'agents/:agentId/chat/:sessionId?',
        element: <LegacyChatRedirect />,
      },
      {
        path: 'agents/:agentId/editor',
        element: (
          <Suspense fallback={<PageLoader />}>
            <AgentEditorPage />
          </Suspense>
        ),
      },
      
      {
        path: 'configurations',
        children: [
          {
            index: true,
            element: <Navigate to={routes.providers()} replace />,
          },
          {
            path: 'providers',
            element: <ProvidersPage />,
          },
          {
            path: 'secrets',
            element: <SecretsPage />,
          },
          {
            path: 'variables',
            element: <VariablesPage />,
          },
          {
            path: 'webhooks',
            element: <WebhooksPage />,
          },
          {
            path: 'collections',
            element: <CollectionsPage />,
          },
          {
            path: 'collections/:collectionId/records',
            element: <CollectionRecordsPage />,
          },
          {
            path: 'schedules',
            element: <SchedulesPage />,
          },
        ],
      },
      {
        path: 'workspaces',
        children: [
          {
            index: true,
            element: <WorkspacesPage />,
          },
          {
            path: ':workspaceId',
            element: <WorkspaceDetailPage />,
          },
        ],
      },
      {
        path: 'chats',
        element: <ChatPage />,
      },
      {
        path: 'chats/:sessionId',
        element: <ChatPage />,
      },
      {
        path: 'monitoring',
        children: [
          {
            index: true,
            element: <Navigate to={routes.runs()} replace />,
          },
          {
            path: 'sessions',
            element: <SessionsPage />,
          },
          {
            path: 'runs',
            element: <RunsPage />,
          },
          {
            path: 'files',
            element: <FilesPage />,
          },
        ],
      },
      {
        path: 'settings',
        children: [
          {
            index: true,
            element: <Navigate to={routes.settingsSystem()} replace />,
          },
          {
            path: 'system',
            element: (
              <ProtectedRoute adminOnly>
                <Suspense fallback={<PageLoader />}>
                  <SystemSettings />
                </Suspense>
              </ProtectedRoute>
            ),
          },
          {
            path: 'users',
            element: (
              <ProtectedRoute adminOnly>
                <Suspense fallback={<PageLoader />}>
                  <UsersSettings />
                </Suspense>
              </ProtectedRoute>
            ),
          },
          {
            path: 'api-keys',
            element: (
              <Suspense fallback={<PageLoader />}>
                <ApiKeysSettings />
              </Suspense>
            ),
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: (
      <Suspense fallback={<PageLoader />}>
        <NotFoundPage />
      </Suspense>
    ),
    errorElement: (
      <Suspense fallback={<PageLoader />}>
        <ErrorPage />
      </Suspense>
    ),
  },
]);
