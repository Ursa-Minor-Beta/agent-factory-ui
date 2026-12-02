import { useMemo } from 'react';
import { ReactFlow, ReactFlowProvider, Background, Controls, type Node, type NodeMouseHandler, type Viewport } from '@xyflow/react';
import { Box, Text } from '@mantine/core';
import { nodeTypes } from '../nodes';
import { edgeTypes } from '../edges';
import { buildAgentCanvas, getEdgeType, getLayoutDirection, type NodeDiffStatus } from '../utils/agentDiff';
import type { Agent } from '../../../types/agent';

interface ReadOnlyFlowProps {
  title: string;
  agent: Pick<Agent, 'nodes' | 'editorData'>;
  statuses: Map<string, NodeDiffStatus>;
  selectedNodeId: string | null;
  viewport?: Viewport;
  onNodeClick: (nodeId: string) => void;
  onViewportChange?: (viewport: Viewport) => void;
}

export function ReadOnlyFlow({ title, agent, statuses, selectedNodeId, viewport, onNodeClick, onViewportChange }: ReadOnlyFlowProps) {
  const canvas = useMemo(() => buildAgentCanvas(agent, statuses), [agent, statuses]);
  const nodes = useMemo<Node[]>(
    () => canvas.nodes.map((node) => ({ ...node, selected: node.id === selectedNodeId })),
    [canvas.nodes, selectedNodeId]
  );
  const edgeType = getEdgeType(agent);

  const handleNodeClick: NodeMouseHandler = (_, node) => onNodeClick(node.id);

  return (
    <Box style={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 0, height: '100%' }}>
      <Text size="xs" fw={600} c="dimmed" tt="uppercase" style={{ position: 'absolute', top: 8, left: 12, zIndex: 5 }}>
        {title} · {getLayoutDirection(agent) === 'TB' ? 'top to bottom' : 'left to right'}
      </Text>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={canvas.edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          defaultEdgeOptions={{ type: edgeType }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          onNodeClick={handleNodeClick}
          viewport={viewport}
          onViewportChange={onViewportChange}
          fitView={!viewport}
          proOptions={{ hideAttribution: true }}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </ReactFlowProvider>
    </Box>
  );
}
