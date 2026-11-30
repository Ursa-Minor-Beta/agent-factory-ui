import { useEffect, useState } from 'react';
import { runsApi } from '../../../api';
import { WAITING_RUNS_CHANGED_EVENT } from '../../../layout/useWaitingRunsCount';

const POLL_INTERVAL_MS = 30_000;
const LIMIT = 100;

// Ids of sessions whose chat run waits for human input - marked in the sidebar
export function useWaitingSessions(): Set<string> {
  const [sessionIds, setSessionIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const { runs } = await runsApi.listAll({ status: 'waiting', triggerType: 'chat', limit: LIMIT });
        const ids = runs.flatMap((run) => {
          const id = run.sessionId ?? (run.triggeredBy?.triggerType === 'chat' ? run.triggeredBy.sessionId : undefined);
          return id ? [id] : [];
        });
        if (!cancelled) setSessionIds(new Set(ids));
      } catch {
        // Keep the last marks
      }
    };
    load();
    const interval = setInterval(load, POLL_INTERVAL_MS);
    window.addEventListener(WAITING_RUNS_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener(WAITING_RUNS_CHANGED_EVENT, load);
    };
  }, []);

  return sessionIds;
}
