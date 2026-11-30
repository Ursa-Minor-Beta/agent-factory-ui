import type { Agent, Session, InputSchema, MessageToolCall, MessageStatus, HumanInputRequest } from '../../types';
import type { RunStep } from '../../components/AgentStream';

export interface MessageAttachment {
  name: string;
  type: 'image' | 'binary';
  data: string;
  size: string;
}

// Parsed file reference from message.files array
export interface FileRef {
  index: number;
  fileId: string;
  fieldName: string;
  mimeType: string; // Extracted from placeholder
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  attachments?: MessageAttachment[];
  fileRefs?: FileRef[]; // Parsed file references for lazy loading
  createdAt: string;
  runId?: string;
  rawInput?: Record<string, unknown>; // Original input for user messages (for repeat)
  toolCalls?: MessageToolCall[]; // Assistant messages: top-level tools used for the answer
  status?: MessageStatus; // Assistant messages: failed - content is the error message, cancelled - stopped by the user, waiting - paused on human nodes
  waitingFor?: HumanInputRequest[]; // status 'waiting' only
}

export interface QueuedMessage {
  id: string;
  input: Record<string, unknown>;
}

export interface ChatHeaderProps {
  agent: Agent | null;
  // All-chats page, new chat: pick the agent in place of its name
  onSelectAgent?: (agentId: string | null) => void;
  workspaceName?: string;
  isIncognito: boolean;
  isMobile: boolean;
  sidebarVisible: boolean;
  onOpenSidebar: () => void;
  onToggleSidebar: () => void;
  onEditAgent: () => void;
}

export interface ChatInputProps {
  onSend: (input: Record<string, unknown>) => void;
  sending: boolean;
  inputSchema: InputSchema;
  draftKey: string;
  isMobile: boolean;
  onCancel?: () => void;
  onHeightChange?: (height: number) => void;
  // Paused run: its questions replace the input fields
  waiting?: { runId: string; requests: HumanInputRequest[]; onAnswered: (requestId: string) => void };
}

// Helper to extract input schema from agent nodes
export function getInputSchema(agent: Agent): InputSchema {
  const inputNode = agent.nodes.find((node) => node.type === 'input');
  if (inputNode?.data?.schema && Object.keys(inputNode.data.schema).length > 0) {
    return inputNode.data.schema;
  }
  // Return empty schema if no inputs defined (will show just Run button)
  return {};
}

export interface ChatMessagesProps {
  currentRunId?: string;
  messages: ChatMessage[];
  loading: boolean;
  sending: boolean;
  agentName: string;
  isNewChat: boolean;
  isIncognito: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onViewRun: (runId: string) => void;
  onRepeat: (input: Record<string, unknown>) => void;
  statusText?: string;
  steps?: RunStep[];
  // Open human input requests of the live run
  waiting?: HumanInputRequest[];
  onHumanAnswered: (runId: string, requestId: string) => void;
  inputHeight?: number;
}

export interface ChatSidebarProps {
  sessions: Session[];
  // All-chats page: show each session's agent
  showAgent?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  // Sessions whose run waits for human input
  waitingSessionIds?: Set<string>;
  // All-chats page: filter sessions by agent
  agentFilter?: string | null;
  onAgentFilterChange?: (agentId: string | null) => void;
  currentSessionId: string | null;
  loading: boolean;
  onNewChat: (incognito?: boolean) => void;
  onSelectSession: (session: Session) => void;
  onDeleteSession: (id: string, e: React.MouseEvent) => void;
  onRenameSession: (id: string, title: string) => Promise<void>;
}
