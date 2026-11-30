import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLocalStorage, useMediaQuery } from '@mantine/hooks';
import { runsApi, sessionsApi } from '../../../api';
import { routes } from '../../../config/routes';
import { isRunActive, type Agent, type Session, type InputSchema, type HumanInputRequest } from '../../../types';
import type { ChatMessage, QueuedMessage } from '../types';
import { useAgentViewModel } from './useAgentViewModel';
import { useSessionsViewModel } from './useSessionsViewModel';
import { useMessagesViewModel } from './useMessagesViewModel';
import { useStreamViewModel } from './useStreamViewModel';
import { useWaitingSessions } from './useWaitingSessions';
import type { RunStep } from '../../../components/AgentStream';

export interface UseChatViewModelReturn {
  // Agent picked for a new chat
  setNewChatAgentId: (agentId: string | null) => void;
  // Sessions of this agent only (null = all)
  sessionsAgentFilter: string | null;
  setSessionsAgentFilter: (agentId: string | null) => void;

  // Agent
  agent: Agent | null;
  agentLoading: boolean;
  agentError: string;
  workspaceName?: string;
  inputSchema: InputSchema;

  // Sessions
  sessions: Session[];
  sessionsLoading: boolean;
  sessionsLoadingMore: boolean;
  waitingSessionIds: Set<string>;
  loadMoreSessions: () => Promise<void>;
  currentSessionId: string | null;
  isIncognitoSession: boolean;
  isNewChat: boolean;
  startIncognito: boolean;
  selectSession: (session: Session) => void;
  deleteSession: (id: string) => Promise<void>;
  renameSession: (id: string, title: string) => Promise<void>;
  startNewChat: (incognito?: boolean) => void;

  // Messages
  messages: ChatMessage[];
  messagesLoading: boolean;
  hasMoreMessages: boolean;
  loadingMoreMessages: boolean;
  loadMoreMessages: () => Promise<void>;

  // Stream/Send
  sending: boolean;
  currentRunId: string | null;
  statusText?: string;
  steps: RunStep[];
  waiting: HumanInputRequest[];
  onHumanAnswered: (runId: string, requestId: string) => void;
  send: (input: Record<string, unknown>) => void;
  cancel: () => Promise<void>;
  onRepeat: (input: Record<string, unknown>) => void;

  // UI State
  isMobile: boolean;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  sessionToDelete: string | null;
  setSessionToDelete: (id: string | null) => void;
  confirmDeleteSession: () => Promise<void>;
  inputHeight: number;
  setInputHeight: (height: number) => void;

  // Computed
  draftKey: string;

  // Actions
  openEditAgent: () => void;
  handleDeleteSession: (id: string, e: React.MouseEvent) => void;
}

export function useChatViewModel(): UseChatViewModelReturn {
  const { sessionId: urlSessionId } = useParams<{ sessionId?: string }>();
  // ?agentId= - open this agent's latest session, or a new chat with it (links from agent cards, editor, ...)
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetAgentId = searchParams.get('agentId');

  const isMobile = useMediaQuery('(max-width: 768px)') ?? false;

  // UI State - sidebar visible by default on desktop, persisted
  const [sidebarOpen, setSidebarOpenState] = useState(() => {
    const saved = localStorage.getItem('chat-sidebar-open');
    return saved !== null ? saved === 'true' : true;
  });
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [inputHeight, setInputHeight] = useState(100);

  const [sessionsAgentFilter, setSessionsAgentFilter] = useLocalStorage<string | null>({
    key: 'chats-sessions-agent-filter',
    defaultValue: null,
    getInitialValueInEffect: false,
  });

  // ViewModels
  const sessionsVM = useSessionsViewModel(sessionsAgentFilter ?? undefined, urlSessionId, routes.chats, !presetAgentId);
  const messagesVM = useMessagesViewModel(sessionsVM.currentSessionId);

  // Agent of the open session, or the one picked for a new chat (remembered)
  const [newChatAgentId, setNewChatAgentId] = useLocalStorage<string | null>({
    key: 'chats-new-chat-agent',
    defaultValue: null,
    getInitialValueInEffect: false,
  });
  // Agent of a session missing from the loaded list (older, or just created by this page)
  const [extraSessionAgent, setExtraSessionAgent] = useState<{ sessionId: string; agentId: string } | null>(null);
  const currentSessionId = sessionsVM.currentSessionId;
  const listedAgentId = sessionsVM.sessions.find((s) => s.id === currentSessionId)?.agentId;
  const sessionAgentId = !currentSessionId
    ? undefined
    : listedAgentId ?? (extraSessionAgent?.sessionId === currentSessionId ? extraSessionAgent.agentId : undefined);
  const agentId = currentSessionId ? sessionAgentId : newChatAgentId ?? undefined;

  // Preset agent from the link: filter the sessions by it and open its latest one (no general
  // auto-select meanwhile), or a new chat with it; the param is dropped either way
  useEffect(() => {
    if (!presetAgentId) return;
    let stale = false;
    setNewChatAgentId(presetAgentId);
    setSessionsAgentFilter(presetAgentId);
    sessionsApi
      .list({ agentId: presetAgentId, status: 'active', sortBy: 'updatedAt', sortOrder: 'desc', limit: 1 })
      .then(({ items }) => items[0]?.id)
      .catch(() => undefined)
      .then((sessionId) => {
        if (!stale) navigate(routes.chats(sessionId), { replace: true });
      });
    return () => {
      stale = true;
    };
  }, [presetAgentId, setNewChatAgentId, setSessionsAgentFilter, navigate]);

  useEffect(() => {
    if (!currentSessionId || currentSessionId.startsWith('incognito_') || sessionsVM.loading || listedAgentId) return;
    if (extraSessionAgent?.sessionId === currentSessionId) return;
    let stale = false;
    sessionsApi
      .getById(currentSessionId)
      .then((session) => {
        if (!stale) setExtraSessionAgent({ sessionId: session.id, agentId: session.agentId });
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [currentSessionId, sessionsVM.loading, listedAgentId, extraSessionAgent]);

  const agentVM = useAgentViewModel(agentId);

  // Computed
  const isNewChat = !sessionsVM.currentSessionId && messagesVM.messages.length === 0;

  // Session of the followed run - the stream is dropped (run goes on) when the user leaves it
  const streamSessionRef = useRef<string | null>(null);

  // Stream callbacks
  const streamCallbacks = useMemo(
    () => ({
      onInit: (data: { runId: string; sessionId: string; isNewSession: boolean }) => {
        streamSessionRef.current = data.sessionId;
        // The new session isn't in the list yet - keep its agent
        if (agentId) setExtraSessionAgent({ sessionId: data.sessionId, agentId });
        if (data.isNewSession && data.sessionId) {
          sessionsVM.handleNewSession(data.sessionId, data.sessionId.startsWith('incognito_'));
        }
      },
      onMessage: (message: ChatMessage) => {
        messagesVM.upsertRunMessage(message);
      },
    }),
    [sessionsVM, messagesVM, agentId]
  );

  const streamVM = useStreamViewModel(
    agentId,
    sessionsVM.currentSessionId,
    isNewChat && sessionsVM.startIncognito,
    streamCallbacks
  );

  const { sending, resume: resumeRun, answered, abort: abortStream } = streamVM;

  // Leaving the session drops its stream - the run goes on and is picked up again on return
  useEffect(() => {
    if (streamSessionRef.current && streamSessionRef.current !== sessionsVM.currentSessionId) {
      streamSessionRef.current = null;
      abortStream();
    }
  }, [sessionsVM.currentSessionId, abortStream]);

  // Session loaded: follow its run if it's still going - a waiting reply, or a user message with no reply yet
  // Waits for the session's agent (all-chats page) - runs once per loaded session
  const { loadedSessionId, messages: loadedMessages } = messagesVM;
  const checkedSessionRef = useRef<string | null>(null);
  useEffect(() => {
    if (!loadedSessionId || !agentId || sending || checkedSessionRef.current === loadedSessionId) return;
    checkedSessionRef.current = loadedSessionId;
    const last = loadedMessages[loadedMessages.length - 1];
    if (!last) return;
    let stale = false;
    const follow = (runId: string) => {
      if (stale) return;
      streamSessionRef.current = loadedSessionId;
      resumeRun(runId);
    };
    if (last.role === 'assistant' && last.status === 'waiting' && last.runId) {
      follow(last.runId);
    } 
    else if (last.role === 'user') {
      runsApi
        .listAll({ sessionId: loadedSessionId, sortBy: 'startedAt', sortOrder: 'desc', limit: 1 })
        .then(({ runs }) => {
          if (runs[0] && isRunActive(runs[0].status)) follow(runs[0].id);
        })
        .catch(() => {});
    }
    return () => {
      stale = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per loaded session
  }, [loadedSessionId, agentId]);

  // Answer sent from a card: the live run goes on in its stream; a history card starts following its run
  const onHumanAnswered = useCallback(
    (runId: string, requestId: string) => {
      if (runId === streamVM.currentRunId) {
        answered(requestId);
        return;
      }
      if (sending) return;
      streamSessionRef.current = sessionsVM.currentSessionId;
      resumeRun(runId);
    },
    [streamVM.currentRunId, sending, answered, resumeRun, sessionsVM.currentSessionId]
  );

  // Waiting sessions from the server, plus the open one while its live run waits (answered = not waiting)
  const serverWaitingSessionIds = useWaitingSessions();
  const waitingSessionIds = useMemo(() => {
    const ids = new Set(serverWaitingSessionIds);
    if (currentSessionId && streamVM.currentRunId) {
      if (streamVM.waiting.length > 0) ids.add(currentSessionId);
      else ids.delete(currentSessionId);
    }
    return ids;
  }, [serverWaitingSessionIds, currentSessionId, streamVM.currentRunId, streamVM.waiting.length]);

  // The live run's waiting message is shown by the run status footer instead
  const messages = useMemo(
    () => messagesVM.messages.filter((m) => !(m.status === 'waiting' && m.runId && m.runId === streamVM.currentRunId)),
    [messagesVM.messages, streamVM.currentRunId]
  );

  // Wrapped send that adds optimistic user message
  const sendNow = useCallback(
    (input: Record<string, unknown>) => {
      const userMessage = streamVM.createUserMessage(input);
      messagesVM.addMessage(userMessage);
      streamVM.send(input);
    },
    [streamVM, messagesVM]
  );

  // Messages sent while a run is active are queued and sent one by one after it finishes
  const [queue, setQueue] = useState<QueuedMessage[]>([]);

  const send = useCallback(
    (input: Record<string, unknown>) => {
      if (streamVM.sending || queue.length > 0) {
        setQueue((prev) => [...prev, { id: crypto.randomUUID(), input }]);
        return;
      }
      sendNow(input);
    },
    [streamVM.sending, queue.length, sendNow]
  );

  // Flush next queued message once the run ends
  useEffect(() => {
    if (streamVM.sending || queue.length === 0) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    sendNow(next.input);
  }, [streamVM.sending, queue, sendNow]);

  // Stop clears the queue
  const cancel = useCallback(async () => {
    setQueue([]);
    await streamVM.cancel();
  }, [streamVM]);

  // Repeat sends a new message with given input
  const onRepeat = useCallback(
    (input: Record<string, unknown>) => {
      if (streamVM.sending) return;
      send(input);
    },
    [send, streamVM.sending]
  );

  // New chat clears messages and starts with the current agent
  const startNewChat = useCallback(
    (incognito = false) => {
      if (agentId) setNewChatAgentId(agentId);
      setQueue([]);
      messagesVM.clearMessages();
      sessionsVM.startNewChat(incognito);
    },
    [messagesVM, sessionsVM, agentId, setNewChatAgentId]
  );

  // Delete session with confirmation
  const handleDeleteSession = useCallback((id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessionToDelete(id);
  }, []);


  const setSidebarOpen = (open: boolean) => {
    setSidebarOpenState(open);
    localStorage.setItem('chat-sidebar-open', String(open));
  };

  const confirmDeleteSession = useCallback(async () => {
    if (!sessionToDelete) return;

    try {
      const wasCurrentSession = sessionsVM.currentSessionId === sessionToDelete;
      await sessionsVM.deleteSession(sessionToDelete);
      if (wasCurrentSession) {
        messagesVM.clearMessages();
      }
    } finally {
      setSessionToDelete(null);
    }
  }, [sessionToDelete, sessionsVM, messagesVM]);

  // Select session clears current messages (they'll reload)
  const selectSession = useCallback(
    (session: Session) => {
      setQueue([]);
      sessionsVM.selectSession(session);
    },
    [sessionsVM]
  );

  // Open edit agent modal
  const openEditAgent = useCallback(() => {
    if (agentVM.agent) {
      window.dispatchEvent(
        new CustomEvent('open-agent-modal', { detail: { agentId: agentVM.agent.id } })
      );
    }
  }, [agentVM.agent]);

  const draftKey = `chat-draft-${agentId ?? 'none'}-${sessionsVM.currentSessionId || 'new'}`;

  return {
    setNewChatAgentId,
    sessionsAgentFilter,
    setSessionsAgentFilter,

    // Agent
    agent: agentVM.agent,
    agentLoading: agentVM.loading,
    agentError: agentVM.error,
    workspaceName: agentVM.workspaceName,
    inputSchema: agentVM.inputSchema,

    // Sessions
    sessions: sessionsVM.sessions,
    sessionsLoading: sessionsVM.loading,
    sessionsLoadingMore: sessionsVM.loadingMore,
    waitingSessionIds,
    loadMoreSessions: sessionsVM.loadMore,
    currentSessionId: sessionsVM.currentSessionId,
    isIncognitoSession: sessionsVM.isIncognitoSession,
    isNewChat,
    startIncognito: sessionsVM.startIncognito,
    selectSession,
    deleteSession: sessionsVM.deleteSession,
    renameSession: sessionsVM.renameSession,
    startNewChat,

    // Messages
    messages,
    messagesLoading: messagesVM.loading,
    hasMoreMessages: messagesVM.hasMore,
    loadingMoreMessages: messagesVM.loadingMore,
    loadMoreMessages: messagesVM.loadMore,

    // Stream
    sending: streamVM.sending,
    currentRunId: streamVM.currentRunId,
    statusText: streamVM.statusText,
    steps: streamVM.steps,
    waiting: streamVM.waiting,
    onHumanAnswered,
    send,
    cancel,
    onRepeat,

    // UI
    isMobile,
    sidebarOpen,
    setSidebarOpen,
    sessionToDelete,
    setSessionToDelete,
    confirmDeleteSession,
    inputHeight,
    setInputHeight,

    // Computed
    draftKey,

    // Actions
    openEditAgent,
    handleDeleteSession,
  };
}
