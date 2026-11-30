import type { NodeTypeName } from '../nodes';
import type { ProviderType } from './provider';

export type NodeStatus = 'pending' | 'running' | 'waiting' | 'completed' | 'failed' | 'skipped';
export type RunStatus = 'pending' | 'running' | 'waiting' | 'completed' | 'failed' | 'cancelling' | 'cancelled';

// Open question of a paused `human` node - answered on the top-level run via runsApi.submitHumanInput(id)
export interface HumanInputRequest {
  id: string;
  runId: string; // Run that contains the node (a sub-agent run when nested)
  nodeId: string;
  // [nodeId] at top level; [callerNodeId, agentName, ..., nodeId] when nested
  path: string[];
  prompt: string; // Markdown
  choices?: string[];
  requestedAt: string;
}

// "Middle › Approver" - agent names along the path of a nested request; null at top level
export function getHumanInputSource(request: HumanInputRequest): string | null {
  const path = request.path ?? [];
  if (path.length <= 1) return null;
  return path.filter((_, index) => index % 2 === 1).join(' › ');
}

// Run is still going on the server (waiting = paused on human nodes)
export const isRunActive = (status?: RunStatus) => status === 'pending' || status === 'running' || status === 'waiting';

export type RunTrigger =
  | { triggerType: 'agent_node'; nodeId: string }
  | { triggerType: 'tool_call'; nodeId: string; toolName?: string }
  | { triggerType: 'chat'; sessionId?: string }
  | { triggerType: 'api' }
  | { triggerType: 'schedule'; scheduleId: string; scheduledFor: string }
  | { triggerType: 'webhook'; webhookId: string };

export type RunTriggerType = RunTrigger['triggerType'];

export const triggerLabels: Record<RunTriggerType, string> = {
  chat: 'Chat',
  api: 'API',
  schedule: 'Schedule',
  agent_node: 'Agent node',
  tool_call: 'Tool call',
  webhook: 'Webhook',
};

export const triggerColors: Record<RunTriggerType, string> = {
  chat: 'cyan',
  api: 'grape',
  schedule: 'teal',
  agent_node: 'gray',
  tool_call: 'gray',
  webhook: 'orange',
};

// Child-run triggers (agent_node / tool_call) carry the parent node id
export function getTriggerNodeId(trigger?: RunTrigger): string | undefined {
  return trigger && 'nodeId' in trigger ? trigger.nodeId : undefined;
}

export function getTriggerWebhookId(trigger?: RunTrigger): string | undefined {
  return trigger?.triggerType === 'webhook' ? trigger.webhookId : undefined;
}

export function getTriggerToolName(trigger?: RunTrigger): string | undefined {
  return trigger?.triggerType === 'tool_call' ? trigger.toolName : undefined;
}

export interface NodeState {
  nodeType: NodeTypeName;
  status: NodeStatus;
  input?: unknown;
  output?: unknown;
  state?: unknown;
  providerConfig?: { id: string; name: string; provider?: ProviderType } | null;
  error?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface Run {
  id: string;
  agentId: string;
  agentName?: string;
  userId: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown> | null;
  status: RunStatus;
  nodeStates: Record<string, NodeState>;
  error?: string | null;
  startedAt: string;
  completedAt?: string | null;
  parentRunId?: string;
  triggeredBy?: RunTrigger; // Old runs may have none
  childRuns?: Run[]; // Only when includeChildren=true
  childRunIds?: string[];
  usage?: Record<string, TokenUsage>; // Total per provider, includes child runs; old runs may have none
  waitingFor?: HumanInputRequest[]; // status 'waiting' only
}

// Summary returned by list endpoints (without input/output/nodeStates)
export interface RunSummary {
  id: string;
  agentId: string;
  agentName: string;
  userId: string;
  sessionId?: string;
  status: RunStatus;
  serviceStatus: 'active' | 'inactive';
  error: string | null;
  startedAt: string;
  completedAt: string | null;
  parentRunId?: string;
  triggeredBy?: RunTrigger; // Old runs may have none
  childRunIds?: string[]; // Only when includeChildren=true
  usage?: Record<string, TokenUsage>; // Total per provider, includes child runs; old runs may have none
  waitingFor?: HumanInputRequest[]; // status 'waiting' only, if the list endpoint returns it
}

export interface RunDetailsModalProps {
  runId: string | null;
  opened: boolean;
  onClose: () => void;
}

export const statusColors: Record<RunStatus, string> = {
  pending: 'gray',
  running: 'blue',
  waiting: 'yellow',
  completed: 'green',
  failed: 'red',
  cancelling: 'orange',
  cancelled: 'gray',
};

export const nodeStatusColors: Record<NodeStatus, string> = {
  pending: 'gray',
  running: 'blue',
  waiting: 'yellow',
  completed: 'green',
  failed: 'red',
  skipped: 'orange',
};

export function formatDuration(startedAt: string, completedAt?: string | null): string {
  const start = new Date(startedAt).getTime();
  const end = completedAt ? new Date(completedAt).getTime() : Date.now();
  const duration = end - start;

  if (duration < 1000) return `${duration}ms`;
  if (duration < 60000) return `${(duration / 1000).toFixed(1)}s`;
  return `${(duration / 60000).toFixed(1)}m`;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
}

function asUsage(value: unknown): TokenUsage | null {
  const usage = (value as { usage?: Partial<TokenUsage> } | null | undefined)?.usage;
  if (!usage || typeof usage !== 'object') return null;
  return { inputTokens: Number(usage.inputTokens) || 0, outputTokens: Number(usage.outputTokens) || 0 };
}

// LLM nodes report `usage` in their output (or state)
export function getNodeUsage(state: NodeState): TokenUsage | null {
  return asUsage(state.output) ?? asUsage(state.state) ?? asUsage(state);
}

export function getRunProviderNames(run: Run): string[] {
  const names = new Set<string>();
  for (const state of Object.values(run.nodeStates)) {
    if (state.providerConfig?.name) names.add(state.providerConfig.name);
  }
  return [...names];
}

export function getRunUsage(run: Run): TokenUsage | null {
  const total: TokenUsage = { inputTokens: 0, outputTokens: 0 };
  let found = false;
  for (const state of Object.values(run.nodeStates)) {
    const usage = getNodeUsage(state);
    if (!usage) continue;
    found = true;
    total.inputTokens += usage.inputTokens;
    total.outputTokens += usage.outputTokens;
  }
  return found ? total : null;
}

// Sum of a server usage record over all providers
export function sumProviderUsage(usage?: Record<string, TokenUsage>): TokenUsage | null {
  if (!usage || Object.keys(usage).length === 0) return null;
  const total: TokenUsage = { inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
  for (const u of Object.values(usage)) {
    total.inputTokens += u.inputTokens || 0;
    total.outputTokens += u.outputTokens || 0;
    total.cachedTokens! += u.cachedTokens || 0;
  }
  return total;
}

// Split the server total (run + descendants) into the run's own usage and its child runs' usage
export function getRunUsageSplit(run: Run): { total: TokenUsage; own: TokenUsage; children: TokenUsage } | null {
  const total = sumProviderUsage(run.usage);
  if (!total) return null;
  const children: TokenUsage = { inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
  for (const child of run.childRuns ?? []) {
    const u = sumProviderUsage(child.usage);
    if (!u) continue;
    children.inputTokens += u.inputTokens;
    children.outputTokens += u.outputTokens;
    children.cachedTokens! += u.cachedTokens ?? 0;
  }
  const own: TokenUsage = {
    inputTokens: Math.max(0, total.inputTokens - children.inputTokens),
    outputTokens: Math.max(0, total.outputTokens - children.outputTokens),
    cachedTokens: Math.max(0, (total.cachedTokens ?? 0) - (children.cachedTokens ?? 0)),
  };
  return { total, own, children };
}

export function formatTokens(count: number): string {
  return count.toLocaleString();
}

// Resolve nodeRef references in run output
// Format: "nodeRef:<nodeId>:<handle>"
const isEmptyObject = (value: unknown) => !value || (typeof value === 'object' && Object.keys(value).length === 0);

// Minimal run logging: finished nodes keep only status/timing, no input/output/state
export function isNodeStateRedacted(state: NodeState): boolean {
  return (state.status === 'completed' || state.status === 'failed' || state.status === 'skipped')
    && state.input === undefined && state.output === undefined && state.state === undefined;
}

// Minimal run logging: finished run with empty input/output and only redacted nodes
export function isRunRedacted(run: Run): boolean {
  if (isRunActive(run.status)) return false;
  const states = Object.values(run.nodeStates ?? {});
  return isEmptyObject(run.input) && isEmptyObject(run.output) && states.length > 0 && states.every(isNodeStateRedacted);
}

export function resolveRunOutput(run: Run): Record<string, unknown> {
  if (!run.output) return {};

  const resolved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(run.output)) {
    if (typeof value === 'string' && value.startsWith('nodeRef:')) {
      // Parse: "nodeRef:<nodeId>:<handle>"
      const [, nodeId, handle] = value.split(':');
      const nodeOutput = run.nodeStates[nodeId]?.output as Record<string, unknown> | undefined;
      resolved[key] = nodeOutput?.[handle];
    } else {
      resolved[key] = value;
    }
  }
  return resolved;
}
