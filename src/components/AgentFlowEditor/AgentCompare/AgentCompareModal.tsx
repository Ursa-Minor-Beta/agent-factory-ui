import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Modal, Group, Button, Text, Switch, Loader, Alert, Box, Tabs, Badge, Stack, Tooltip } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconAlertCircle } from '@tabler/icons-react';
import type { Viewport } from '@xyflow/react';
import { agentsApi } from '../../../api';
import type { Agent } from '../../../types/agent';
import { countDiff, diffAgentNodes, getLayoutDirection } from '../utils/agentDiff';
import { ReadOnlyFlow } from './ReadOnlyFlow';
import { NodeDiffModal } from './NodeDiffModal';
import './AgentCompareModal.css';

// Earlier state of an agent - a saved version or a GitHub commit
export type AgentSnapshot = Pick<Agent, 'nodes' | 'editorData'>;

export interface AgentCompareRequest {
  // e.g. "Version from 02.12.2026, 14:30"
  title: string;
  load: () => Promise<AgentSnapshot>;
  actionLabel: string;
  actionIcon: ReactNode;
  onAction: () => void;
}

interface AgentCompareModalProps {
  agentId: string;
  request: AgentCompareRequest | null;
  onClose: () => void;
}

export function AgentCompareModal({ agentId, request, onClose }: AgentCompareModalProps) {
  const isMobile = useMediaQuery('(max-width: 768px)');
  const [snapshot, setSnapshot] = useState<AgentSnapshot | null>(null);
  const [current, setCurrent] = useState<Agent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [syncView, setSyncView] = useState(true);
  const [viewport, setViewport] = useState<Viewport | undefined>();

  // Compare with the saved agent - that's what restore/pull replaces
  useEffect(() => {
    if (!request) return;
    setSnapshot(null);
    setCurrent(null);
    setError(null);
    setViewport(undefined);
    Promise.all([request.load(), agentsApi.getById(agentId)])
      .then(([loaded, agent]) => {
        setSnapshot(loaded);
        setCurrent(agent);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load agent'));
  }, [agentId, request]);

  const statuses = useMemo(
    () => diffAgentNodes(snapshot?.nodes ?? [], current?.nodes ?? []),
    [snapshot, current]
  );
  const counts = countDiff(statuses);
  // Mirroring pan/zoom only makes sense when both graphs flow the same way
  const sameDirection = !snapshot || !current || getLayoutDirection(snapshot) === getLayoutDirection(current);
  const synced = syncView && sameDirection && !isMobile;

  const handleClose = () => {
    setSelectedNodeId(null);
    onClose();
  };

  const handleAction = () => {
    if (!request) return;
    handleClose();
    request.onAction();
  };

  const handleSyncChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSyncView(event.currentTarget.checked);
    setViewport(undefined);
  };

  const flowProps = {
    statuses,
    selectedNodeId,
    viewport: synced ? viewport : undefined,
    onNodeClick: setSelectedNodeId,
    onViewportChange: synced ? setViewport : undefined,
  };

  const snapshotFlow = snapshot && <ReadOnlyFlow title="Snapshot" agent={snapshot} {...flowProps} />;
  const currentFlow = current && <ReadOnlyFlow title="Current" agent={current} {...flowProps} />;
  const loaded = snapshot && current;

  return (
    <Modal
      opened={!!request}
      onClose={handleClose}
      fullScreen
      title={
        <Stack gap={2}>
          <Text fw={600}>{request?.title} ↔ current</Text>
          {loaded && (
            <Group gap="xs">
              <Badge size="sm" variant="light" color="green">+{counts.added} added</Badge>
              <Badge size="sm" variant="light" color="red">−{counts.removed} removed</Badge>
              <Badge size="sm" variant="light" color="yellow">{counts.changed} changed</Badge>
            </Group>
          )}
        </Stack>
      }
      styles={{ body: { height: 'calc(100vh - 80px)', display: 'flex', flexDirection: 'column', gap: 8 } }}
    >
      <Group justify="space-between">
        <Text size="xs" c="dimmed">Click a node to see its details</Text>
        <Group gap="sm">
          {!isMobile && (
            <Tooltip label="Layout direction differs" disabled={sameDirection}>
              <div>
                <Switch size="xs" label="Sync view" checked={synced} disabled={!sameDirection} onChange={handleSyncChange} />
              </div>
            </Tooltip>
          )}
          <Button size="xs" leftSection={request?.actionIcon} onClick={handleAction} disabled={!loaded}>
            {request?.actionLabel}
          </Button>
        </Group>
      </Group>

      {error ? (
        <Alert color="red" icon={<IconAlertCircle size={16} />}>{error}</Alert>
      ) : !loaded ? (
        <Group justify="center" style={{ flex: 1 }}><Loader /></Group>
      ) : isMobile ? (
        <Tabs defaultValue="snapshot" keepMounted={false} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Tabs.List>
            <Tabs.Tab value="snapshot">Snapshot</Tabs.Tab>
            <Tabs.Tab value="current">Current</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="snapshot" className="agent-compare-canvas" style={{ flex: 1 }}>{snapshotFlow}</Tabs.Panel>
          <Tabs.Panel value="current" className="agent-compare-canvas" style={{ flex: 1 }}>{currentFlow}</Tabs.Panel>
        </Tabs>
      ) : (
        <Box style={{ flex: 1, display: 'flex', gap: 8, minHeight: 0 }}>
          <Box className="agent-compare-canvas" style={{ flex: 1, display: 'flex' }}>{snapshotFlow}</Box>
          <Box className="agent-compare-canvas" style={{ flex: 1, display: 'flex' }}>{currentFlow}</Box>
        </Box>
      )}

      <NodeDiffModal
        nodeId={selectedNodeId}
        status={selectedNodeId ? statuses.get(selectedNodeId) : undefined}
        before={snapshot?.nodes.find((n) => n.id === selectedNodeId)}
        after={current?.nodes.find((n) => n.id === selectedNodeId)}
        onClose={() => setSelectedNodeId(null)}
      />
    </Modal>
  );
}
