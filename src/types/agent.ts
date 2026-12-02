// Input Schema types (for agent input nodes)
export interface InputFieldSchema {
  type: 'string' | 'number' | 'boolean' | 'enum';
  // Allowed values for 'enum' fields
  options?: string[];
  required?: boolean;
  default?: unknown;
  description?: string;
}

export interface InputSchema {
  [fieldName: string]: InputFieldSchema;
}

export interface AgentNode {
  id: string;
  type: string;
  position?: { x: number; y: number };
  // Ordering-only dependencies: ids of nodes that must finish (or be skipped) before this node runs
  runAfter?: string[];
  // Skipped at runtime; not allowed on input/output nodes
  disabled?: boolean;
  data: {
    schema?: InputSchema;
    [key: string]: unknown;
  };
}

export interface CanvasSettings {
  layoutDirection?: 'LR' | 'TB';
  edgeType?: string;
}

export interface EditorViewport {
  x: number;
  y: number;
  zoom: number;
}

// Manual edge geometry, see AgentFlowEditor/edges/EdgeSmart
export interface EdgeLayout {
  turn?: number; // turn coordinate of a forward edge
  back?: { side: 'before' | 'after'; value: number }; // middle line of a back edge
}

export interface EditorData {
  nodePositions?: Record<string, { x: number; y: number }>;
  canvasSettings?: CanvasSettings;
  viewport?: EditorViewport;
  edgeLayout?: Record<string, EdgeLayout>;
  [key: string]: unknown;
}

export interface AgentGitHubInfo {
  repository: string;
  path: string;
  rootId?: string;
}

export interface AgentSettings {
  minimalRunLogging?: boolean; // Runs (and child runs) store only statuses, timestamps and usage
}

export interface Agent {
  id: string;
  userId: string;
  name: string;
  description?: string;
  nodes: AgentNode[];
  editorData?: EditorData;
  status: 'draft' | 'published';
  workspaceId?: string;
  workspaceName?: string;
  defaultName?: string;
  systemName?: string;
  github?: AgentGitHubInfo | null;
  nodesCount?: number;
  settings?: AgentSettings;
  createdAt: string;
  updatedAt: string;
}

// GET /api/workspaces/:id/agent-graph - relations of a workspace's agents, incl. cross-workspace callers/callees
export interface AgentGraphNode {
  id: string;
  name: string;
  workspaceId: string | null;
  workspaceName: string | null;
  external: boolean; // agent from another workspace
  missing: boolean; // referenced agent that doesn't exist (deleted) or isn't accessible
}

export interface AgentGraphEdge {
  from: string;
  to: string | null; // null when the target is resolved at runtime (dynamic)
  kind: 'agent-node' | 'agent-tool';
  nodeId: string;
  toolName: string | null;
  dynamic: boolean;
}

export interface AgentGraphBuiltin {
  agentId: string;
  nodeId: string;
  toolName: string;
}

export interface AgentGraph {
  nodes: AgentGraphNode[];
  edges: AgentGraphEdge[];
  builtins: AgentGraphBuiltin[];
}

export interface AgentQueryParams {
  id?: string;
  name?: string;
  description?: string;
  workspaceId?: string | null; // null = agents not assigned to any workspace (sent as 'null')
  createdAfter?: string;
  createdBefore?: string;
  sortBy?: 'name' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
  skip?: number;
  limit?: number;
}

export interface AgentListResponse {
  agents: Agent[];
  total: number;
}

// GET /api/agents/:id/versions - historical snapshots of an agent
export interface AgentVersion extends Agent {
  agentIdRef: string;
}

export interface AgentVersionListResponse {
  versions: AgentVersion[];
  total: number;
}

export interface AgentForm {
  name: string;
  description: string;
}

export interface AgentEditModalProps {
  opened: boolean;
  onClose: () => void;
  agent: Agent | null;
  onSave: () => void;
  isMobile: boolean;
}

export interface AgentJsonModalProps {
  agent: Agent | null;
  onClose: () => void;
  onSave: () => void;
}

// Export types
export interface ExportedAgent {
  name: string;
  description?: string;
  nodes: AgentNode[];
  originalId: string;
}

export interface ExportedCollection {
  name: string;
  description?: string | null;
  fields: unknown[];
}

export interface ExportedSecret {
  name: string;
  description: string;
}

export interface AgentExportData {
  version: string;
  exportedAt: string;
  workspace?: {
    name: string;
    description?: string;
  };
  agent: ExportedAgent;
  dependencies: ExportedAgent[];
  collections: ExportedCollection[];
  secrets: ExportedSecret[];
  providers: string[];
}

// Import types
export interface AgentImportRequest {
  package: AgentExportData;
  workspaceId?: string;
}

export interface CreatedCollection {
  id: string;
  name: string;
}

export interface ImportCollectionSchema {
  name: string;
  schema: {
    description?: string;
    fields: Array<{
      name: string;
      type: string;
      required: boolean;
      index: boolean;
      description?: string;
    }>;
  };
}

export interface AgentImportWarnings {
  missingSecrets?: string[];
  missingVariables?: string[];
  missingProviders?: string[];
  collectionsWithoutSchema?: string[];
  missingCollections?: ImportCollectionSchema[];
  // Items that exist globally (optional - backend may not provide these)
  globalSecrets?: string[];
  globalVariables?: string[];
  globalProviders?: string[];
  globalCollections?: string[];
}

export interface AgentImportResponse {
  workspaceId: string;
  workspaceName: string;
  agentId: string;
  agentIdMap: Record<string, string>;
  warnings: AgentImportWarnings;
  createdCollections?: CreatedCollection[];
}
