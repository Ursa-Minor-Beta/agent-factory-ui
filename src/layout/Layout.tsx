import { Suspense, useEffect, useState, lazy } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppShell, Box, Burger, Divider, Center, Group, Loader, Text } from '@mantine/core';
import { useDisclosure, useLocalStorage, useMediaQuery } from '@mantine/hooks';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspaceNav } from './useWorkspaceNav';
import { NavbarHeader } from './NavbarHeader';
import { NavbarLinks } from './NavbarLinks';
import { UserMenu } from './UserMenu';
import { WorkspaceModal } from '../components/Workspace';
import { workspacesApi } from '../api/workspaces';
import { routes } from '../config/routes';
import type { NavItem } from './types';
import { useWaitingRunsCount } from './useWaitingRunsCount';
import { config } from '../config';
import { getPageTitle } from './pageTitle';

// Lazy load global modals
const RunDetailsModal = lazy(() =>
  import('../components/RunDetailsModal').then((module) => ({
    default: module.RunDetailsModal,
  }))
);

const ScheduleModal = lazy(() =>
  import('../components/Schedules/ScheduleModal').then((module) => ({
    default: module.ScheduleModal,
  }))
);

const AgentModalWrapper = lazy(() =>
  import('../components/AgentCreateModal').then((module) => ({
    default: module.AgentModalWrapper,
  }))
);

export function Layout() {
  const { user } = useAuth();
  const location = useLocation();
  const isMobile = useMediaQuery('(max-width: 48em)');
  const [mobileOpened, { toggle: toggleMobile, close: closeMobile }] = useDisclosure();
  const [collapsed, setCollapsed] = useLocalStorage({
    key: 'nav-sidebar-collapsed',
    defaultValue: true,
  });

  const [createWorkspaceOpened, { open: openCreateWorkspace, close: closeCreateWorkspace }] = useDisclosure();
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const navigate = useNavigate();
  const navItems = useWorkspaceNav(openCreateWorkspace);

  const handleCreateWorkspace = async (data: { name: string; description: string }) => {
    try {
      setCreatingWorkspace(true);
      const created = await workspacesApi.create(data);

      // Dispatch event to update sidebar
      window.dispatchEvent(new CustomEvent('workspace-created', { detail: { workspace: created } }));
      closeCreateWorkspace();
      navigate(routes.workspace(created.id));
    } catch (err) {
      console.error('Failed to create workspace:', err);
    } finally {
      setCreatingWorkspace(false);
    }
  };

  // Update browser tab title based on current page
  useEffect(() => {
    const findLabel = (items: NavItem[], path: string): string | null => {
      for (const item of items) {
        if (item.children) {
          const childLabel = findLabel(item.children, path);
          if (childLabel) return childLabel;
        }
        if (path === item.path || path.startsWith(item.path + '/')) {
          return item.label;
        }
      }
      return null;
    };

    const pageLabel = findLabel(navItems, location.pathname);
    document.title = getPageTitle() ?? (pageLabel ? `${config.appName} | ${pageLabel}` : config.appName);
  }, [location.pathname, navItems]);

  const filterNavItems = (items: NavItem[]): NavItem[] => {
    return items
      .map((item) => {
        if (item.children) {
          const filteredChildren = filterNavItems(item.children);
          if (filteredChildren.length === 0) return null;
          return { ...item, children: filteredChildren };
        }
        if (item.adminOnly && user?.role !== 'admin') return null;
        return item;
      })
      .filter((item): item is NavItem => item !== null);
  };

  const waitingCount = useWaitingRunsCount();
  // Runs waiting for human input - counted on Monitoring > Runs
  const filteredNavItems = filterNavItems(navItems).map((item) =>
    item.children
      ? { ...item, children: item.children.map((child) => (child.path === routes.runs() ? { ...child, badge: waitingCount } : child)) }
      : item
  );
  const navCollapsed = collapsed && !isMobile;
  const navbarWidth = navCollapsed ? 64 : 240;

  return (
    <AppShell
      header={{ height: 50, collapsed: !isMobile }}
      navbar={{
        width: navbarWidth,
        breakpoint: 'sm',
        collapsed: { mobile: !mobileOpened },
      }}
      padding="md"
    >
      <AppShell.Header hiddenFrom="sm">
        <Group h="100%" px="md" gap="sm">
          <Burger opened={mobileOpened} onClick={toggleMobile} size="sm" />
          <Text fw={600} size="lg">{config.appName}</Text>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar
        // p="xs"
        style={{
          backgroundColor: 'var(--mantine-color-body)',
          borderRight: '1px solid var(--mantine-color-default-border)',
          transition: 'width 200ms ease',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box visibleFrom="sm">
          <NavbarHeader
            collapsed={navCollapsed}
            setCollapsed={setCollapsed}
            mobileOpened={mobileOpened}
            toggleMobile={toggleMobile}
          />

          <Divider mb={1}/>
        </Box>

        <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '8px' }}>
          <NavbarLinks
            items={filteredNavItems}
            collapsed={navCollapsed}
            closeMobile={closeMobile}
          />
        </div>

        <Divider mt={1}/>

        <UserMenu collapsed={navCollapsed} />
      </AppShell.Navbar>

      <AppShell.Main style={{ minHeight: '100vh' }}>
        <Suspense fallback={<Center style={{ height: '100%', minHeight: 400 }}><Loader /></Center>}>
          <Outlet />
        </Suspense>
      </AppShell.Main>

      {/* Global modals - read state from URL */}
      <Suspense fallback={null}>
        <ScheduleModal />
        <RunDetailsModal />
        <AgentModalWrapper />
      </Suspense>

      <WorkspaceModal
        opened={createWorkspaceOpened}
        onClose={closeCreateWorkspace}
        workspace={null}
        onSave={handleCreateWorkspace}
        saving={creatingWorkspace}
      />
    </AppShell>
  );
}
