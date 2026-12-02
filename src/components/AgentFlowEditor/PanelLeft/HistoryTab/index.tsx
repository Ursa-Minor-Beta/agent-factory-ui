import { useCallback, useEffect, useState, memo } from 'react';
import { Stack, Alert, Text, Loader, Timeline, Group, ActionIcon, Tooltip, ScrollArea } from '@mantine/core';
import { IconAlertCircle, IconEye, IconHistory, IconRestore } from '@tabler/icons-react';
import { agentsApi } from '../../../../api';
import type { Agent, AgentVersion } from '../../../../types/agent';
import { AgentCompareModal, type AgentCompareRequest } from '../../AgentCompare';
import { VersionRestoreModal } from './VersionRestoreModal';

const PAGE_SIZE = 50;

interface HistoryTabProps {
  agent: Partial<Agent> | null;
  savedAt?: number;
  dirty?: boolean;
  onReloadAgent?: () => void;
}

export const HistoryTab = memo(function HistoryTab({ agent, savedAt, dirty, onReloadAgent }: HistoryTabProps) {
  const agentId = agent?.id;
  const [versions, setVersions] = useState<AgentVersion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [compareRequest, setCompareRequest] = useState<AgentCompareRequest | null>(null);
  const [restoreVersion, setRestoreVersion] = useState<AgentVersion | null>(null);

  const loadPage = useCallback(async (skip: number) => {
    if (!agentId) return;
    setLoading(true);
    setError(null);
    try {
      const page = await agentsApi.listVersions(agentId, { skip, limit: PAGE_SIZE });
      setVersions((prev) => (skip === 0 ? page.versions : [...prev, ...page.versions]));
      setTotal(page.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load versions');
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  // Reload from the start on agent change and after each save (a save adds a snapshot)
  useEffect(() => {
    loadPage(0);
  }, [loadPage, savedAt]);

  const handleLoadMore = () => {
    if (!loading && versions.length < total) loadPage(versions.length);
  };

  const handlePreview = (version: AgentVersion) => {
    setCompareRequest({
      title: `Version from ${new Date(version.updatedAt).toLocaleString()}`,
      load: async () => version,
      actionLabel: 'Restore this version',
      actionIcon: <IconRestore size={14} />,
      onAction: () => setRestoreVersion(version),
    });
  };

  const handleRestored = () => {
    setRestoreVersion(null);
    onReloadAgent?.();
    // Restore snapshots the current state, so the list changes
    loadPage(0);
  };

  if (!agentId) {
    return (
      <Stack gap="md" p="xs">
        <Alert color="gray" icon={<IconAlertCircle size={16} />}>
          Save the agent first to see its history
        </Alert>
      </Stack>
    );
  }

  return (
    <ScrollArea h="100%" onBottomReached={handleLoadMore}>
      <Stack gap="xs" p="xs">
        {error && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} p="xs">
            {error}
          </Alert>
        )}

        {!loading && !error && versions.length === 0 && (
          <Text size="xs" c="dimmed">No previous versions yet. A version is created on each save.</Text>
        )}

        {versions.length > 0 && (
          <Timeline bulletSize={20} lineWidth={2}>
            {versions.map((version) => (
              <Timeline.Item
                key={version.id}
                bullet={<IconHistory size={12} />}
                title={
                  <Group gap={4} justify="space-between" align="flex-start" wrap="nowrap">
                    <Text size="xs" lineClamp={1} style={{ flex: 1, minWidth: 0 }}>
                      {new Date(version.updatedAt).toLocaleString()}
                    </Text>
                    <Group gap={2} wrap="nowrap" style={{ flexShrink: 0 }}>
                      <Tooltip label="Preview changes">
                        <ActionIcon size="xs" variant="subtle" onClick={() => handlePreview(version)}>
                          <IconEye size={14} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label="Restore this version">
                        <ActionIcon size="xs" variant="subtle" onClick={() => setRestoreVersion(version)}>
                          <IconRestore size={14} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Group>
                }
              >
                <Text size="xs" c="dimmed" lineClamp={1}>
                  {version.name} · {version.nodes?.length ?? version.nodesCount ?? 0} nodes
                </Text>
              </Timeline.Item>
            ))}
          </Timeline>
        )}

        {loading && (
          <Group justify="center" py="xs">
            <Loader size="sm" />
          </Group>
        )}
      </Stack>

      <AgentCompareModal agentId={agentId} request={compareRequest} onClose={() => setCompareRequest(null)} />
      <VersionRestoreModal
        agentId={agentId}
        version={restoreVersion}
        dirty={dirty}
        onClose={() => setRestoreVersion(null)}
        onRestored={handleRestored}
      />
    </ScrollArea>
  );
});
