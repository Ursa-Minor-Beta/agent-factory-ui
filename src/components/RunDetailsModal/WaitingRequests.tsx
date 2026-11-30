import { useEffect, useState } from 'react';
import { Alert, Anchor, Stack, Text } from '@mantine/core';
import { runsApi } from '../../api';
import type { Run } from '../../types';
import { HumanInputList } from '../HumanInput';
import { useRunDetailsModal } from './useRunDetailsModal';

// Follows parentRunId up to the top-level run - answers go there
function useTopLevelRunId(run: Run): string | null {
  const [topId, setTopId] = useState<string | null>(run.parentRunId ? null : run.id);

  useEffect(() => {
    if (!run.parentRunId) {
      setTopId(run.id);
      return;
    }
    let cancelled = false;
    (async () => {
      let parentId: string | undefined = run.parentRunId;
      let current = parentId!;
      while (parentId) {
        current = parentId;
        parentId = (await runsApi.getById(parentId)).parentRunId;
      }
      if (!cancelled) setTopId(current);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [run.id, run.parentRunId]);

  return topId;
}

/**
 * Open human input requests of a waiting run: answer form on a top-level run,
 * read-only with a link to the top-level run on a sub-agent run.
 */
export function WaitingRequests({ run, onChange }: { run: Run; onChange: () => void }) {
  const { openRunDetails } = useRunDetailsModal();
  const topRunId = useTopLevelRunId(run);
  const requests = run.waitingFor ?? [];
  if (run.status !== 'waiting' || requests.length === 0) return null;

  if (!run.parentRunId) {
    return <HumanInputList runId={run.id} requests={requests} onAnswered={onChange} onAlreadyAnswered={onChange} />;
  }

  return (
    <Stack gap="xs">
      <Alert color="yellow" variant="light" p="xs">
        <Text size="sm">
          This sub-agent run waits for input. Answer it on the{' '}
          {topRunId ? (
            <Anchor size="sm" onClick={() => openRunDetails(topRunId)}>top-level run</Anchor>
          ) : (
            'top-level run'
          )}
          .
        </Text>
      </Alert>
      <HumanInputList runId={run.id} requests={requests} readOnly />
    </Stack>
  );
}
