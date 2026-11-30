import { api } from './client';
import type { Session, Message, ChatResponse, HumanInputRequest, RunStatus } from '../types';

// SSE Event types
export interface ChatInitEvent {
  runId: string;
  sessionId: string;
  isNewSession: boolean;
}

export interface ChatStatusEvent {
  nodeId: string;
  status: 'started' | 'completed' | 'failed' | 'skipped' | 'waiting';
  statusText?: string;
}

// Node status inside a sub-agent (any depth) called by the running agent
export interface ChatSubagentStatusEvent extends ChatStatusEvent {
  agentId: string;
  agentName: string;
  path: string; // "parentNode / SUB: node / SUBSUB: node" - one segment per nesting level
  nodeType?: string;
}

// Server-side tool called by an LLM node (builtin or agent tool) - 'started', then 'completed' / 'failed' with the same toolCallId.
// 'failed' = the tool returned an error to the LLM, the run usually goes on
export interface ChatToolCallEvent {
  toolCallId: string;
  name: string;
  toolType: 'builtin' | 'agent';
  nodeId: string;
  path: string; // Same format as ChatSubagentStatusEvent.path
  status: 'started' | 'completed' | 'failed';
  args?: Record<string, unknown>; // 'started' only
  error?: string; // 'failed' only
  durationMs?: number; // 'completed' / 'failed' only
}

// Chat runs: ChatResult; other runs: { runId, status } (no response)
export interface ChatDoneEvent {
  response?: string;
  files?: string[];
  runId: string;
  sessionId?: string;
  isNewSession?: boolean;
  cancelled?: boolean;
  status?: RunStatus;
}

// Run paused on human nodes - the stream stays open and goes on once they are answered
export interface ChatWaitingEvent {
  runId: string;
  sessionId?: string;
  response?: string;
  waiting: HumanInputRequest[];
}

export interface ChatErrorEvent {
  code: string;
  message: string;
  runId?: string;
}

// Server asks the UI to execute a client tool - the run waits until the result is posted to runsApi.submitToolResult
export interface ChatClientToolCallEvent {
  runId: string;
  toolCallId: string;
  name: string;
  args: Record<string, unknown>;
}

// Tool executed by the UI, exposed to the given LLM nodes of the agent
export interface ChatClientTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON schema
  nodeIds: string[];
}

export interface ChatStreamCallbacks {
  onInit?: (data: ChatInitEvent) => void;
  onStatus?: (data: ChatStatusEvent) => void;
  onSubagentStatus?: (data: ChatSubagentStatusEvent) => void;
  onClientToolCall?: (data: ChatClientToolCallEvent) => void;
  onToolCall?: (data: ChatToolCallEvent) => void;
  onWaiting?: (data: ChatWaitingEvent) => void;
  onDone?: (data: ChatDoneEvent) => void;
  onError?: (data: ChatErrorEvent) => void;
}

export interface CancelChatResponse {
  cancelled: boolean;
  cancelledChildRunIds: string[];
}

export interface ListSessionsResponse {
  items: Session[];
  total: number;
}

export type SessionsSortBy = 'status' | 'createdAt' | 'updatedAt';

export interface SessionsQueryParams {
  agentId?: string;
  status?: 'active' | 'archived';
  sortBy?: SessionsSortBy;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export interface ChatInput {
  input: Record<string, unknown>;
  sessionId?: string;
  // Title of a new session
  sessionName?: string;
  incognito?: boolean;
  clientTools?: ChatClientTool[];
}

function buildQueryString(params: SessionsQueryParams): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      searchParams.append(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export interface SessionListResponse {
  items: Session[];
  total: number;
}

export interface SessionUpdate {
  title?: string | null;
  status?: 'active' | 'archived';
}

export interface DeleteSessionsParams {
  id?: string | string[];
  agentId?: string | string[];
}

export interface DeleteSessionsResponse {
  deletedCount: number;
}

export const sessionsApi = {
  list: (params: SessionsQueryParams = {}) =>
    api.get<SessionListResponse>(`/api/sessions${buildQueryString(params)}`),

  getById: (id: string) =>
    api.get<Session>(`/api/sessions/${id}`),

  update: (id: string, data: SessionUpdate) =>
    api.patch<Session>(`/api/sessions/${id}`, data),

  delete: (params: DeleteSessionsParams) =>
    api.post<DeleteSessionsResponse>('/api/sessions/delete', params),

  getMessages: (id: string, limit?: number, offset?: number) => {
    const params = new URLSearchParams();
    if (limit !== undefined) params.append('limit', String(limit));
    if (offset !== undefined) params.append('offset', String(offset));
    const qs = params.toString();
    return api.get<Message[]>(`/api/sessions/${id}/messages${qs ? `?${qs}` : ''}`);
  },

  chat: (agentId: string, data: ChatInput, signal?: AbortSignal) =>
    api.post<ChatResponse>(`/api/agents/${agentId}/chat`, data, { signal }),

  // Starts a chat turn - follow it with runsApi.followEvents(runId)
  chatStart: (agentId: string, data: ChatInput, signal?: AbortSignal) =>
    api.post<ChatInitEvent>(`/api/agents/${agentId}/chat/start`, data, { signal }),

  // Cancel chat by runId
  cancelChat: (agentId: string, runId: string) =>
    api.post<CancelChatResponse>(`/api/agents/${agentId}/cancel`, { runId }),
};
