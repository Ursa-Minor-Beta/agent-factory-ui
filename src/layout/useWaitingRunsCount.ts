import { useEffect, useState } from 'react';
import { runsApi } from '../api';

const POLL_INTERVAL_MS = 30_000;
// Dispatched after an answer from anywhere in the app - refreshes the count right away
export const WAITING_RUNS_CHANGED_EVENT = 'waiting-runs-changed';

// Number of chat runs waiting for human input, shown on the Chats nav item
export function useWaitingRunsCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const { total } = await runsApi.listAll({ status: 'waiting', triggerType: 'chat', limit: 1 });
        if (!cancelled) setCount(total);
      } catch {
        // Keep the last count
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

  return count;
}
