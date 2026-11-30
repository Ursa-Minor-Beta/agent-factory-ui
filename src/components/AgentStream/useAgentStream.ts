import { useCallback, useEffect, useRef, useState } from 'react';
import { sessionsApi, runsApi, ApiError } from '../../api';
import type { ChatClientToolCallEvent, ChatInitEvent, ChatInput, ChatStreamCallbacks } from '../../api/sessions';
import { resolveRunOutput, type HumanInputRequest, type MessageToolCall } from '../../types';
import { toolLabel } from './ToolCalls';

// One node status or tool call of the run; depth 0 = running agent, 1+ = inside a (nested) sub-agent
export interface RunStep {
  nodeId: string;
  label: string;
  depth: number;
  status: string;
  statusText?: string;
  // Tool call steps only - one step per call, updated in place when it finishes
  tool?: {
    toolCallId: string;
    name: string;
    toolType: 'builtin' | 'agent' | 'client';
    label?: string; // UI tools: summary of what was done
    args?: Record<string, unknown>;
    error?: string | string[];
    durationMs?: number;
  };
}

// Outcome of a UI tool executed by the page
export interface ClientToolOutcome {
  ok: boolean;
  label?: string;
  errors?: string[];
}

export interface AgentStreamHandlers extends Omit<ChatStreamCallbacks, 'onClientToolCall'> {
  // Executes the UI tool (and posts its result); the outcome is shown as a tool step
  onClientToolCall?: (event: ChatClientToolCallEvent) => Promise<ClientToolOutcome>;
}

const CONNECTION_LOST = 'Connection to the server was lost before the run finished';
// Reconnects in a row without receiving an event before giving up; delay grows per attempt
const MAX_RECONNECTS = 5;
const RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 5_000;

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timeout);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });

// Path "parentNode / SUB: node / SUBSUB: node" - segment count gives nesting
const pathDepth = (path: string) => path.split(' / ').length - 1;

export interface AgentStreamResult {
  runId?: string;
  response?: string;
  cancelled?: boolean; // Run cancelled on the server
  aborted?: boolean; // Stream aborted on the client
  error?: string;
  toolCalls?: MessageToolCall[]; // Finished top-level tool calls (server + UI), in call order
}

/**
 * Streams an agent run and tracks its state: running, runId, node steps, latest status text, open human
 * input requests (waiting), error. start() begins a chat turn (sessionsApi.chatStart), resume() follows a run
 * that is already going (e.g. after a page refresh); both follow runsApi.followEvents and reconnect on drops
 * with Last-Event-ID. Per-run handlers receive the raw stream events on top of that.
 * Starting a new run aborts the previous stream; the stream is aborted on unmount - dropping it doesn't
 * cancel the run, except runs with client tools (nobody would answer them any more).
 */
export function useAgentStream() {
  const [running, setRunning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  // runId, steps and error stay after the run ends - reset on the next start
  const [runId, setRunId] = useState<string | null>(null);
  const [steps, setSteps] = useState<RunStep[]>([]);
  const [statusText, setStatusText] = useState<string>();
  const [error, setError] = useState('');
  const [errorRunId, setErrorRunId] = useState<string>();
  // Open human input requests while the run is paused
  const [waiting, setWaiting] = useState<HumanInputRequest[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  // Agent + run id of the ongoing run, for server-side cancel
  const runRef = useRef<{ agentId: string; runId: string | null; clientTools: boolean } | null>(null);

  // begin returns the id of the run to follow
  const follow = useCallback(
    async (
      agentId: string,
      begin: (signal: AbortSignal) => Promise<string>,
      handlers: AgentStreamHandlers,
      clientTools: boolean
    ): Promise<AgentStreamResult> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const run = { agentId, runId: null as string | null, clientTools };
      runRef.current = run;
      // Events of a replaced run must not touch the state of the newer one
      const isCurrent = () => abortRef.current === controller;

      setRunning(true);
      setCancelling(false);
      setRunId(null);
      setSteps([]);
      setStatusText('Sending...');
      setError('');
      setErrorRunId(undefined);
      setWaiting([]);

      const result: AgentStreamResult = {};
      // Top-level tool calls by toolCallId, insertion order = call order
      const toolCalls = new Map<string, Omit<MessageToolCall, 'id' | 'status'> & { status?: MessageToolCall['status'] }>();
      const fail = (message: string, failedRunId?: string) => {
        result.error = message;
        if (!isCurrent()) return;
        setError(message);
        setErrorRunId(failedRunId);
      };
      // Any event after 'waiting' means the run goes on
      const resumed = () => {
        if (isCurrent()) setWaiting((prev) => (prev.length ? [] : prev));
      };
      const addStep = (step: RunStep) => {
        if (!isCurrent()) return;
        resumed();
        setSteps((prev) => [...prev, step]);
        if (step.statusText) setStatusText(step.statusText);
      };
      const startTool = (toolCallId: string, name: string, toolType: NonNullable<RunStep['tool']>['toolType'], nodeId: string, depth: number, args?: Record<string, unknown>) => {
        if (depth === 0) toolCalls.set(toolCallId, { name });
        // No statusText: the tool list shows its progress, the status line stays on the node status
        addStep({
          nodeId,
          label: toolLabel(name),
          depth,
          status: 'running',
          tool: { toolCallId, name, toolType, args },
        });
      };
      // Parallel calls finish in any order - match by toolCallId
      const finishTool = (toolCallId: string, status: MessageToolCall['status'], patch: Partial<NonNullable<RunStep['tool']>>) => {
        const call = toolCalls.get(toolCallId);
        if (call) Object.assign(call, { status, label: patch.label, error: patch.error });
        if (!isCurrent()) return;
        setSteps((prev) => prev.map((step) =>
          step.tool?.toolCallId === toolCallId ? { ...step, status, tool: { ...step.tool, ...patch } } : step
        ));
      };

      let finished = false;
      // 'done' without the chat result ({ runId, status }) - the reply is read from the stored run
      let doneWithoutResponse = false;
      const callbacks: Omit<ChatStreamCallbacks, 'onInit'> = {
        ...handlers,
        onStatus: (event) => {
          addStep({ nodeId: event.nodeId, label: event.nodeId, depth: 0, status: event.status, statusText: event.statusText });
          handlers.onStatus?.(event);
        },
        onSubagentStatus: (event) => {
          // Path "parentNode / SUB: node / SUBSUB: node" - last segment is the node, segment count gives nesting
          const segments = event.path.split(' / ');
          addStep({
            nodeId: event.nodeId,
            label: segments[segments.length - 1] || `${event.agentName}: ${event.nodeId}`,
            depth: Math.max(1, segments.length - 1),
            status: event.status,
            statusText: event.statusText,
          });
          handlers.onSubagentStatus?.(event);
        },
        onToolCall: (event) => {
          resumed();
          if (event.status === 'started') startTool(event.toolCallId, event.name, event.toolType, event.nodeId, pathDepth(event.path), event.args);
          else finishTool(event.toolCallId, event.status, { error: event.error, durationMs: event.durationMs });
          handlers.onToolCall?.(event);
        },
        onClientToolCall: async (event) => {
          if (!handlers.onClientToolCall) return;
          resumed();
          startTool(event.toolCallId, event.name, 'client', '', 0, event.args);
          const startedAt = Date.now();
          const outcome = await handlers.onClientToolCall(event);
          finishTool(event.toolCallId, outcome.ok ? 'completed' : 'failed', {
            label: outcome.label,
            error: outcome.errors,
            durationMs: Date.now() - startedAt,
          });
        },
        onWaiting: (event) => {
          if (isCurrent()) {
            setWaiting(event.waiting ?? []);
            setStatusText('Waiting for input');
          }
          handlers.onWaiting?.(event);
        },
        onDone: (event) => {
          finished = true;
          resumed();
          doneWithoutResponse = event.response === undefined;
          result.response = event.response ?? '';
          result.cancelled = event.cancelled || event.status === 'cancelled';
          handlers.onDone?.(event);
        },
        onError: (event) => {
          finished = true;
          resumed();
          fail(event.message, event.runId ?? result.runId);
          handlers.onError?.(event);
        },
      };

      try {
        const runId = await begin(controller.signal);
        run.runId = runId;
        result.runId = runId;
        if (isCurrent()) {
          setRunId(runId);
          setStatusText((prev) => (prev === 'Sending...' ? 'Running...' : prev));
        }

        // Follow the events; reconnect on drops - the cursor makes the server send only the missed events
        const cursor: { lastEventId?: string } = {};
        let attempts = 0;
        while (!finished) {
          const before = cursor.lastEventId;
          try {
            await runsApi.followEvents(runId, callbacks, { signal: controller.signal, cursor });
          } 
          catch (err) {
            // HTTP errors (run not found, no access) are final; network failures are retried
            if (!(err instanceof TypeError)) throw err;
          }
          if (finished) break;
          if (cursor.lastEventId !== before) attempts = 0;
          if (++attempts > MAX_RECONNECTS) {
            fail(CONNECTION_LOST, runId);
            break;
          }
          await delay(Math.min(RECONNECT_DELAY_MS * attempts, MAX_RECONNECT_DELAY_MS), controller.signal);
        }

        // The server may send the generic outcome when a fast run finishes before it is tracked as a chat
        if (doneWithoutResponse && !result.cancelled) {
          const stored = await runsApi.getById(runId);
          if (stored.status === 'failed') fail(stored.error || 'Run failed', runId);
          else result.response = JSON.stringify(resolveRunOutput(stored));
        }
      } 
      catch (err) {
        if (isAbort(err)) {
          result.aborted = true;
        } 
        else if (err instanceof TypeError) {
          // fetch network failure - browser message is useless ("Failed to fetch")
          fail(CONNECTION_LOST, result.runId);
        } 
        else {
          fail(err instanceof Error ? err.message : 'Failed to send message', err instanceof ApiError ? err.runId : result.runId);
        }
      } 
      finally {
        const finished = [...toolCalls].flatMap(([id, { status, ...call }]) => (status ? [{ id, status, ...call }] : []));
        if (finished.length) result.toolCalls = finished;
        if (isCurrent()) {
          abortRef.current = null;
          runRef.current = null;
          setRunning(false);
          setCancelling(false);
          setStatusText(undefined);
          setWaiting([]);
        }
      }
      return result;
    },
    []
  );

  // New chat turn
  const start = useCallback(
    (agentId: string, data: ChatInput, handlers: AgentStreamHandlers = {}) =>
      follow(
        agentId,
        async (signal) => {
          const init: ChatInitEvent = await sessionsApi.chatStart(agentId, data, signal);
          handlers.onInit?.(init);
          return init.runId;
        },
        handlers,
        !!data.clientTools?.length
      ),
    [follow]
  );

  // Follow a run that is already going (running or waiting), e.g. after a page refresh
  const resume = useCallback(
    (agentId: string, runId: string, handlers: AgentStreamHandlers = {}) =>
      follow(agentId, async () => runId, handlers, false),
    [follow]
  );

  // Request answered here - hide it until the stream reports what's next
  const answered = useCallback((requestId: string) => {
    setWaiting((prev) => prev.filter((request) => request.id !== requestId));
  }, []);

  // Cancel the run on the server, then drop the stream
  const cancel = useCallback(async () => {
    const run = runRef.current;
    if (!run) return;
    setCancelling(true);
    if (run.runId) {
      try {
        await sessionsApi.cancelChat(run.agentId, run.runId);
      } catch {
        // Ignore cancel errors - aborting the stream ends it anyway
      }
    }
    if (runRef.current === run) abortRef.current?.abort();
  }, []);

  // Drop the stream only
  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearError = useCallback(() => {
    setError('');
    setErrorRunId(undefined);
  }, []);

  useEffect(() => () => {
    // Client tool runs can't go on without this page
    const run = runRef.current;
    if (run?.clientTools && run.runId) sessionsApi.cancelChat(run.agentId, run.runId).catch(() => {});
    abortRef.current?.abort();
  }, []);

  return { running, cancelling, runId, steps, statusText, waiting, error, errorRunId, start, resume, answered, cancel, abort, clearError };
}
