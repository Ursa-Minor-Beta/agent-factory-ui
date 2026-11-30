import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { sessionsApi } from '../../../api';
import type { Session } from '../../../types';

export interface UseSessionsViewModelReturn {
  // State
  sessions: Session[];
  currentSessionId: string | null;
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  isIncognitoSession: boolean;
  startIncognito: boolean;

  // Actions
  loadSessions: () => Promise<Session[]>;
  // Next page, appended (sidebar scrolled to the bottom)
  loadMore: () => Promise<void>;
  selectSession: (session: Session) => void;
  deleteSession: (id: string) => Promise<void>;
  renameSession: (id: string, title: string) => Promise<void>;
  startNewChat: (incognito?: boolean) => void;
  setCurrentSessionId: (id: string | null) => void;
  setStartIncognito: (value: boolean) => void;

  // For stream callbacks
  handleNewSession: (sessionId: string, isIncognito: boolean) => void;
}

const PAGE_SIZE = 50;

const listParams = (agentId?: string) =>
  ({ agentId, status: 'active', sortBy: 'updatedAt', sortOrder: 'desc', limit: PAGE_SIZE }) as const;

/**
 * Sessions of one agent (agentId), or of all agents (agentId undefined), newest first.
 * chatPath builds the page URL of a session (no id = new chat).
 * autoSelect - open the most recent session when the page opens without one.
 */
export function useSessionsViewModel(
  agentId: string | undefined,
  urlSessionId: string | undefined,
  chatPath: (sessionId?: string) => string,
  autoSelect = true
): UseSessionsViewModelReturn {
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(urlSessionId || null);
  const [loading, setLoading] = useState(true);
  const [startIncognito, setStartIncognito] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const isIncognitoSession = currentSessionId?.startsWith('incognito_') || false;

  // Sync currentSessionId with URL
  useEffect(() => {
    setCurrentSessionId(urlSessionId || null);
  }, [urlSessionId]);

  // Reset sessions when agent changes
  useEffect(() => {
    setSessions([]);
    setStartIncognito(false);
  }, [agentId]);

  // Update URL when session changes
  useEffect(() => {
    if (
      urlSessionId !== currentSessionId &&
      currentSessionId &&
      !currentSessionId.startsWith('incognito_')
    ) {
      navigate(chatPath(currentSessionId), { replace: true });
    }
  }, [currentSessionId, urlSessionId, chatPath, navigate]);

  const loadSessions = useCallback(async (): Promise<Session[]> => {
    try {
      setLoading(true);
      const { items, total } = await sessionsApi.list({ ...listParams(agentId), offset: 0 });
      setSessions(items);
      setHasMore(items.length < total);
      return items;
    } catch (err) {
      console.error('Failed to load sessions:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    try {
      setLoadingMore(true);
      const { items, total } = await sessionsApi.list({ ...listParams(agentId), offset: sessions.length });
      // Sessions may move between pages (updatedAt) - skip ones already shown
      setSessions((prev) => {
        const known = new Set(prev.map((s) => s.id));
        return [...prev, ...items.filter((s) => !known.has(s.id))];
      });
      setHasMore(items.length > 0 && sessions.length + items.length < total);
    } catch (err) {
      console.error('Failed to load more sessions:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [agentId, loading, loadingMore, hasMore, sessions.length]);

  // Initial load with auto-select
  useEffect(() => {
    const initSessions = async () => {
      try {
        setLoading(true);
        const { items, total } = await sessionsApi.list({ ...listParams(agentId), offset: 0 });
        setSessions(items);
        setHasMore(items.length < total);

        // Auto-select most recent session only on initial load
        if (autoSelect && !urlSessionId && !startIncognito && items.length > 0) {
          const mostRecent = items[0];
          setCurrentSessionId(mostRecent.id);
          navigate(chatPath(mostRecent.id), { replace: true });
        }
      } catch (err) {
        console.error('Failed to load sessions:', err);
      } finally {
        setLoading(false);
      }
    };

    initSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  const selectSession = useCallback(
    (session: Session) => {
      setCurrentSessionId(session.id);
      setStartIncognito(false);
      navigate(chatPath(session.id));
    },
    [chatPath, navigate]
  );

  const deleteSession = useCallback(
    async (id: string) => {
      await sessionsApi.delete({ id });

      if (currentSessionId === id) {
        setCurrentSessionId(null);
        navigate(chatPath());
      }

      setSessions((prev) => prev.filter((s) => s.id !== id));
    },
    [chatPath, currentSessionId, navigate]
  );

  const renameSession = useCallback(async (id: string, title: string) => {
    await sessionsApi.update(id, { title: title || null });
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title } : s))
    );
  }, []);

  const startNewChat = useCallback(
    (incognito = false) => {
      setCurrentSessionId(null);
      setStartIncognito(incognito);
      navigate(chatPath());
    },
    [chatPath, navigate]
  );

  const handleNewSession = useCallback(
    (sessionId: string, isIncognito: boolean) => {
      setCurrentSessionId(sessionId);
      setStartIncognito(false);
      if (!isIncognito) {
        loadSessions();
      }
    },
    [loadSessions]
  );

  return {
    sessions,
    currentSessionId,
    loading,
    hasMore,
    loadingMore,
    isIncognitoSession,
    startIncognito,
    loadSessions,
    loadMore,
    selectSession,
    deleteSession,
    renameSession,
    startNewChat,
    setCurrentSessionId,
    setStartIncognito,
    handleNewSession,
  };
}
