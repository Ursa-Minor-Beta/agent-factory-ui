import { useCallback } from 'react';
import type { ChatMessage } from '../types';
import type { HumanInputRequest } from '../../../types';
import { parseMessageContent } from '../models/messageParser';
import { formatContent } from '../models/formatting';
import { useAgentStream, type AgentStreamResult, type RunStep } from '../../../components/AgentStream';

export interface StreamState {
  sending: boolean;
  currentRunId: string | null;
  cancelling: boolean;
  statusText?: string;
}

export interface StreamCallbacks {
  onInit?: (data: { runId: string; sessionId: string; isNewSession: boolean }) => void;
  // Final message of the run - replaces its waiting message (same runId) if there is one
  onMessage?: (message: ChatMessage) => void;
}

export interface UseStreamViewModelReturn {
  // State
  sending: boolean;
  currentRunId: string | null;
  cancelling: boolean;
  statusText?: string;
  steps: RunStep[];
  waiting: HumanInputRequest[];

  // Actions
  send: (input: Record<string, unknown>) => Promise<void>;
  // Follow a run that is already going (after a refresh, or a waiting message answered from history)
  resume: (runId: string) => Promise<void>;
  // Human input request answered here - hidden until the run reports what's next
  answered: (requestId: string) => void;
  cancel: () => Promise<void>;
  // Drop the stream without cancelling the run
  abort: () => void;

  // For adding optimistic user message
  createUserMessage: (input: Record<string, unknown>) => ChatMessage;
}

// Assistant message for a finished stream; null when there is nothing to show (aborted / no result)
function resultToMessage(result: AgentStreamResult): ChatMessage | null {
  if (result.aborted) return null;
  // Failed / stopped run - the server stores it as a failed / cancelled message (if the run started), mirror it locally
  if (result.error || result.cancelled) {
    return {
      id: `${result.cancelled ? 'cancelled' : 'error'}-${Date.now()}`,
      role: 'assistant',
      content: result.error ?? '',
      status: result.cancelled ? 'cancelled' : 'failed',
      toolCalls: result.toolCalls,
      createdAt: new Date().toISOString(),
      runId: result.runId,
    };
  }
  // Built once the stream ends - tool calls of the answer are known by then
  if (result.response === undefined) return null;

  const { text, fileRefs } = parseMessageContent(result.response);
  return {
    id: `response-${Date.now()}`,
    role: 'assistant',
    content: text,
    fileRefs: fileRefs.length > 0 ? fileRefs : undefined,
    toolCalls: result.toolCalls,
    createdAt: new Date().toISOString(),
    runId: result.runId,
  };
}

export function useStreamViewModel(
  agentId: string | undefined,
  sessionId: string | null,
  incognito: boolean,
  callbacks: StreamCallbacks
): UseStreamViewModelReturn {
  const stream = useAgentStream();
  const { running: sending, start, resume: resumeStream, cancel, abort, answered } = stream;

  const createUserMessage = useCallback((input: Record<string, unknown>): ChatMessage => {
    return {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: formatContent(input),
      rawInput: input,
      createdAt: new Date().toISOString(),
    };
  }, []);

  const send = useCallback(
    async (input: Record<string, unknown>) => {
      if (!agentId || sending) return;

      const result = await start(
        agentId,
        {
          input,
          sessionId: sessionId || undefined,
          incognito,
        },
        {
          onInit: (data) => callbacks.onInit?.(data),
        }
      );
      const message = resultToMessage(result);
      if (message) callbacks.onMessage?.(message);
    },
    [agentId, sessionId, incognito, sending, start, callbacks]
  );

  const resume = useCallback(
    async (runId: string) => {
      if (!agentId) return;
      const message = resultToMessage(await resumeStream(agentId, runId));
      if (message) callbacks.onMessage?.(message);
    },
    [agentId, resumeStream, callbacks]
  );

  return {
    sending,
    // Run id only while it runs
    currentRunId: sending ? stream.runId : null,
    cancelling: stream.cancelling,
    statusText: stream.statusText,
    steps: stream.steps,
    waiting: stream.waiting,
    send,
    resume,
    answered,
    cancel,
    abort,
    createUserMessage,
  };
}
