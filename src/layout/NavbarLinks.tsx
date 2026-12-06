import { Link, useLocation, useNavigate } from 'react-router-dom';
import { NavLink, Tooltip, AppShell, HoverCard, Stack, Badge, Indicator } from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';
import type { NavItem } from './types';

interface NavbarLinksProps {
  items: NavItem[];
  collapsed: boolean;
  closeMobile: () => void;
}

export function NavbarLinks({ items, collapsed, closeMobile }: NavbarLinksProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [openedItems, setOpenedItems] = useLocalStorage<string[]>({
    key: 'nav-opened-items',
    defaultValue: [],
  });

  const toggleItem = (path: string) => {
    setOpenedItems((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]
    );
  };

  // Action items (e.g. '+ New') run their handler instead of navigating
  const renderChildLink = (child: NavItem, style: React.CSSProperties) =>
    child.onClick ? (
      <NavLink
        key={child.path}
        label={child.label}
        leftSection={child.icon}
        onClick={() => {
          child.onClick!();
          closeMobile();
        }}
        style={style}
      />
    ) : (
      <NavLink
        key={child.path}
        component={Link}
        to={child.path}
        active={location.pathname === child.path}
        label={child.label}
        leftSection={child.icon}
        onClick={closeMobile}
        style={style}
      />
    );

  const renderParentNavLink = (item: NavItem) => {
    const isActive = location.pathname.startsWith(item.path);

    // Fold state is controlled only by the user (persisted); navigation never re-expands it
    const isOpened = openedItems.includes(item.path);

    const navLinkContent = (
      <NavLink
        label={collapsed ? '' : item.label}
        leftSection={item.icon}
        opened={isOpened}
        onChange={() => toggleItem(item.path)}
        active={isActive && (collapsed || !isOpened)}
        onClick={collapsed ? () => navigate(item.path) : undefined}
        style={{
          borderRadius: 'var(--mantine-radius-md)',
          marginBottom: 4,
        }}
        styles={{
          root: {
            justifyContent: collapsed ? 'center' : 'flex-start',
          },
          body: {
            display: collapsed ? 'none' : undefined,
          },
          section: {
            marginRight: collapsed ? 0 : undefined,
          },
        }}
      >
        {!collapsed &&
          item.children?.map((child) =>
            renderChildLink(child, { borderRadius: 'var(--mantine-radius-md)', marginBottom: 2 })
          )}
      </NavLink>
    );

    // When collapsed, wrap with HoverCard to show children on hover
    if (collapsed && item.children && item.children.length > 0) {
      return (
        <HoverCard
          key={item.path}
          width={200}
          position="right-start"
          withArrow
          shadow="md"
          openDelay={100}
          closeDelay={100}
        >
          <HoverCard.Target>{navLinkContent}</HoverCard.Target>
          <HoverCard.Dropdown p="xs" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
            <Stack gap={4}>
              {item.children.map((child) =>
                renderChildLink(child, { borderRadius: 'var(--mantine-radius-md)' })
              )}
            </Stack>
          </HoverCard.Dropdown>
        </HoverCard>
      );
    }

    return <div key={item.path}>{navLinkContent}</div>;
  };

  return (
    <AppShell.Section grow>
      {items.map((item) =>
        item.children ? (
          renderParentNavLink(item)
        ) : (
          <Tooltip
            key={item.path}
            label={item.label}
            position="right"
            disabled={!collapsed}
          >
            <NavLink
              component={Link}
              to={item.path}
              active={location.pathname === item.path}
              label={collapsed ? '' : item.label}
              leftSection={
                collapsed && item.badge ? (
                  <Indicator label={item.badge} size={14} color="yellow" offset={2}>{item.icon}</Indicator>
                ) : item.icon
              }
              rightSection={!collapsed && item.badge ? (
                <Tooltip label="Waiting for input">
                  <Badge size="sm" color="yellow" variant="light">{item.badge}</Badge>
                </Tooltip>
              ) : undefined}
              onClick={closeMobile}
              style={{
                borderRadius: 'var(--mantine-radius-md)',
                marginBottom: 4,
              }}
              styles={{
                root: {
                  justifyContent: collapsed ? 'center' : 'flex-start',
                },
                body: {
                  display: collapsed ? 'none' : undefined,
                },
                section: {
                  marginRight: collapsed ? 0 : undefined,
                },
              }}
            />
          </Tooltip>
        )
      )}
    </AppShell.Section>
  );
}
