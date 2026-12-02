import { useState } from 'react';
import { Modal, Stack, Group, Button, Text, Alert } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { agentsApi } from '../../../../api';
import type { AgentVersion } from '../../../../types/agent';

interface VersionRestoreModalProps {
  agentId: string;
  version: AgentVersion | null;
  dirty?: boolean;
  onClose: () => void;
  onRestored: () => void;
}

export function VersionRestoreModal({ agentId, version, dirty, onClose, onRestored }: VersionRestoreModalProps) {
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState('');

  const handleClose = () => {
    setError('');
    onClose();
  };

  const handleRestore = async () => {
    if (!version) return;
    setRestoring(true);
    setError('');
    try {
      await agentsApi.restoreVersion(agentId, version.id);
      onRestored();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore version');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Modal opened={!!version} onClose={handleClose} title="Restore version" size="sm" centered>
      <Stack gap="sm">
        <Text size="sm">
          Restore the agent to the version from{' '}
          <b>{version && new Date(version.updatedAt).toLocaleString()}</b>?
          The current state is saved as a version first, so you can go back.
        </Text>
        {dirty && (
          <Alert color="orange" icon={<IconAlertCircle size={16} />} p="xs">
            You have unsaved changes - they will be lost.
          </Alert>
        )}
        {error && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} p="xs">
            {error}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={handleClose} disabled={restoring}>Cancel</Button>
          <Button onClick={handleRestore} loading={restoring}>Restore</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
