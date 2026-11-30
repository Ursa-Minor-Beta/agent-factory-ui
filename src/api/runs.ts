import { api } from './client';
import { readSse } from './sse';
import type { Run, RunSummary, RunStatus, RunTriggerType } from '../types';
import type {
  ChatStreamCallbacks,
  ChatStatusEvent,
  ChatSubagentStatusEvent,
  ChatToolCallEvent,
  ChatClientToolCallEvent,
  ChatWaitingEvent,
  ChatDoneEvent,
  ChatErrorEvent,
} from './sessions';

export interface HumanInputAnswer {
  choice?: string;
  data?: unknown;
}

export interface CancelRunResponse {
  id: string;
  status: RunStatus;
  message?: string;
}

export interface ListRunsParams {
  userId?: string;
  agentId?: string;
  sessionId?: string;
  status?: RunStatus;
  startedAfter?: string;
  startedBefore?: string;
  sortBy?: 'startedAt' | 'completedAt';
  sortOrder?: 'asc' | 'desc';
  skip?: number;
  limit?: number;
  includeChildren?: boolean;
  triggerType?: RunTriggerType;
  scheduleId?: string;
}

export interface ListRunsResponse {
  runs: RunSummary[];
  total: number;
}

export interface DeleteRunsParams {
  id?: string | string[];
  agentId?: string | string[];
}

export interface DeleteRunsResponse {
  deletedCount: number;
}

export const runsApi = {
  getById: (id: string, includeChildren?: boolean) =>
    api.get<Run>(`/api/runs/${id}${includeChildren ? '?includeChildren=true' : ''}`),

  cancel: (id: string) =>
    api.post<CancelRunResponse>(`/api/runs/${id}/cancel`),

  // Answer a client-tool-call SSE event; 409 TOOL_CALL_NOT_PENDING if already answered / timed out
  submitToolResult: (id: string, toolCallId: string, result: unknown) =>
    api.post<void>(`/api/runs/${id}/tool-results`, { toolCallId, result }),

  // id - top-level run, requestId - waitingFor[].id; 400 - invalid choice, 409 - not answerable (answered, cancelled, finished)
  submitHumanInput: (id: string, requestId: string, answer: HumanInputAnswer) =>
    api.post<void>(`/api/runs/${id}/human-input/${encodeURIComponent(requestId)}`, answer),

  /**
   * SSE events of a run. Resolves when the server closes the stream (after done / error, or on a drop).
   * cursor.lastEventId is kept up to date - reuse the same cursor on reconnect to get only the missed events.
   * Dropping the stream never cancels the run.
   */
  followEvents: (
    id: string,
    callbacks: Omit<ChatStreamCallbacks, 'onInit'>,
    options: { signal?: AbortSignal; cursor?: { lastEventId?: string } } = {}
  ): Promise<void> => {
    const cursor = options.cursor ?? {};
    return readSse(
      `/api/runs/${id}/events`,
      ({ id: eventId, event, data }) => {
        if (eventId) cursor.lastEventId = eventId;
        switch (event) {
          case 'status': callbacks.onStatus?.(data as ChatStatusEvent); break;
          case 'subagent-status': callbacks.onSubagentStatus?.(data as ChatSubagentStatusEvent); break;
          case 'tool-call': callbacks.onToolCall?.(data as ChatToolCallEvent); break;
          case 'client-tool-call': callbacks.onClientToolCall?.(data as ChatClientToolCallEvent); break;
          case 'waiting': callbacks.onWaiting?.(data as ChatWaitingEvent); break;
          case 'done': callbacks.onDone?.(data as ChatDoneEvent); break;
          case 'error': callbacks.onError?.(data as ChatErrorEvent); break;
        }
      },
      { signal: options.signal, headers: cursor.lastEventId ? { 'Last-Event-ID': cursor.lastEventId } : undefined }
    );
  },

  listAll: (params?: ListRunsParams) => {
    const searchParams = new URLSearchParams();
    if (params?.userId) searchParams.set('userId', params.userId);
    if (params?.agentId) searchParams.set('agentId', params.agentId);
    if (params?.sessionId) searchParams.set('sessionId', params.sessionId);
    if (params?.status) searchParams.set('status', params.status);
    if (params?.startedAfter) searchParams.set('startedAfter', params.startedAfter);
    if (params?.startedBefore) searchParams.set('startedBefore', params.startedBefore);
    if (params?.sortBy) searchParams.set('sortBy', params.sortBy);
    if (params?.sortOrder) searchParams.set('sortOrder', params.sortOrder);
    if (params?.skip !== undefined) searchParams.set('skip', String(params.skip));
    if (params?.limit !== undefined) searchParams.set('limit', String(params.limit));
    if (params?.includeChildren) searchParams.set('includeChildren', 'true');
    if (params?.triggerType) searchParams.set('triggerType', params.triggerType);
    if (params?.scheduleId) searchParams.set('scheduleId', params.scheduleId);
    const query = searchParams.toString();
    return api.get<ListRunsResponse>(`/api/executions${query ? `?${query}` : ''}`);
  },

  deleteRuns: (params: DeleteRunsParams) =>
    api.post<DeleteRunsResponse>('/api/runs/delete', params),
};
