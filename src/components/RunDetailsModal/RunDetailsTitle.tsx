import { Link } from 'react-router-dom';
import { ActionIcon, Anchor, Breadcrumbs, Group, Text, Tooltip } from '@mantine/core';
import { IconArrowLeft, IconPlayerStop, IconRefresh } from '@tabler/icons-react';
import { isRunActive, type Run } from '../../types';
import { buildRunDetailsSearch, type RunTrailItem } from './useRunDetailsModal';
import { RunStatusBadge } from './RunStatusBadge';
import { CopyIconButton, toJson } from './CopyIconButton';

interface RunDetailsTitleProps {
  run: Run | null;
  trail: RunTrailItem[];
  showBackButton: boolean;
  onBack: () => void;
  loading: boolean;
  cancelling: boolean;
  onRefresh: () => void;
  onCancel: () => void;
}

// Breadcrumbs of parent runs + status and actions
export function RunDetailsTitle({ run, trail, showBackButton, onBack, loading, cancelling, onRefresh, onCancel }: RunDetailsTitleProps) {
  const active = run && isRunActive(run.status);
  return (
    <Group gap="sm">
      {showBackButton && (
        <ActionIcon variant="subtle" size="sm" onClick={onBack}>
          <IconArrowLeft size={16} />
        </ActionIcon>
      )}
      <Breadcrumbs separatorMargin={6}>
        {trail.map((item, index) => (
          <Anchor key={item.id} component={Link} to={buildRunDetailsSearch(item.id, trail.slice(0, index))} size="sm">
            {item.name}
          </Anchor>
        ))}
        <Text fw={600}>{run ? run.agentName || run.agentId : 'Run Details'}</Text>
      </Breadcrumbs>
      {run && (
        <>
          <RunStatusBadge status={run.status} size="md" withIcon={false} />
          {/* Paused run is not working - nothing to stop here */}
          {active && run.status !== 'waiting' && (
            <Tooltip label="Stop">
              <ActionIcon variant="subtle" size="sm" color="red" onClick={onCancel} loading={cancelling}>
                <IconPlayerStop size={16} />
              </ActionIcon>
            </Tooltip>
          )}
          {(active || run.status === 'cancelling') && (
            <Tooltip label="Refresh">
              <ActionIcon variant="subtle" size="sm" onClick={onRefresh} loading={loading}>
                <IconRefresh size={16} />
              </ActionIcon>
            </Tooltip>
          )}
          <CopyIconButton value={toJson(run)} label="Copy entire run" size="sm" iconSize={16} />
        </>
      )}
    </Group>
  );
}
