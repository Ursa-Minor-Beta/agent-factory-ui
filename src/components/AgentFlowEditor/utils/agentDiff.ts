import { Position, type Edge, type Node } from '@xyflow/react';
import type { Agent, AgentNode } from '../../../types/agent';
import { DEFAULT_EDGE_TYPE_KEY, DEFAULT_LAYOUT_DIRECTION_KEY } from '../constants';
import { autoLayoutNodes, extractEdges, toFlowNode, type LayoutDirection } from './converters';

export type NodeDiffStatus = 'added' | 'removed' | 'changed' | 'unchanged';

export const DIFF_STATUS_KEY = 'diffStatus';

// Comparable part of a node - position lives in editorData and is ignored
const nodeContent = (node: AgentNode) => JSON.stringify({
  type: node.type,
  data: node.data,
  runAfter: node.runAfter ?? [],
  disabled: !!node.disabled,
});

// Status of every node id across both versions, as seen from `current`
export function diffAgentNodes(previous: AgentNode[], current: AgentNode[]): Map<string, NodeDiffStatus> {
  const result = new Map<string, NodeDiffStatus>();
  const previousById = new Map(previous.map((n) => [n.id, n]));
  const currentIds = new Set(current.map((n) => n.id));

  current.forEach((node) => {
    const old = previousById.get(node.id);
    result.set(node.id, !old ? 'added' : nodeContent(old) === nodeContent(node) ? 'unchanged' : 'changed');
  });
  previous.forEach((node) => {
    if (!currentIds.has(node.id)) result.set(node.id, 'removed');
  });
  return result;
}

export function countDiff(statuses: Map<string, NodeDiffStatus>) {
  const counts = { added: 0, removed: 0, changed: 0 };
  statuses.forEach((status) => {
    if (status !== 'unchanged') counts[status]++;
  });
  return counts;
}

// Same fallbacks as the editor: saved canvas settings, then the user's last choice
export function getLayoutDirection(agent: Pick<Agent, 'editorData'>): LayoutDirection {
  const saved = agent.editorData?.canvasSettings?.layoutDirection ?? localStorage.getItem(DEFAULT_LAYOUT_DIRECTION_KEY);
  return saved === 'TB' ? 'TB' : 'LR';
}

export function getEdgeType(agent: Pick<Agent, 'editorData'>): string {
  return agent.editorData?.canvasSettings?.edgeType ?? localStorage.getItem(DEFAULT_EDGE_TYPE_KEY) ?? 'smart';
}

// Flow nodes/edges of an agent with saved positions and layout direction, as the editor loads them
export function buildAgentCanvas(agent: Pick<Agent, 'nodes' | 'editorData'>, statuses: Map<string, NodeDiffStatus>): { nodes: Node[]; edges: Edge[] } {
  const direction = getLayoutDirection(agent);
  const sourcePosition = direction === 'LR' ? Position.Right : Position.Bottom;
  const targetPosition = direction === 'LR' ? Position.Left : Position.Top;

  const flowNodes = (agent.nodes ?? []).map((n, i) => {
    const node = toFlowNode(n, i);
    const status = statuses.get(n.id) ?? 'unchanged';
    return { ...node, data: { ...node.data, [DIFF_STATUS_KEY]: status }, className: `diff-${status}` };
  });
  const edges = extractEdges(flowNodes);
  const positions = agent.editorData?.nodePositions;
  const nodes = positions
    ? flowNodes.map((node) => ({ ...node, sourcePosition, targetPosition, position: positions[node.id] || node.position }))
    : autoLayoutNodes(flowNodes, edges, direction);

  return { nodes, edges };
}
