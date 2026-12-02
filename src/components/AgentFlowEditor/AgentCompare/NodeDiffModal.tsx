import { Modal, Text, Badge, Group, Code, Table } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import type { AgentNode } from '../../../types/agent';
import type { NodeDiffStatus } from '../utils/agentDiff';

const STATUS_COLORS: Record<NodeDiffStatus, string> = {
  added: 'green',
  removed: 'red',
  changed: 'yellow',
  unchanged: 'gray',
};

interface FieldChange {
  key: string;
  before: unknown;
  after: unknown;
}

// Comparable fields of a node: its data keys plus the node-level settings
const nodeFields = (node: AgentNode): Record<string, unknown> => ({
  type: node.type,
  ...node.data,
  runAfter: node.runAfter,
  disabled: node.disabled,
});

function changedFields(before: AgentNode, after: AgentNode): FieldChange[] {
  const a = nodeFields(before);
  const b = nodeFields(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]))
    .map((key) => ({ key, before: a[key], after: b[key] }));
}

const toText = (value: unknown) =>
  value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value, null, 2);

function ValueCell({ value, color }: { value: unknown; color?: string }) {
  const text = toText(value);
  if (!text) return <Text size="xs" c="dimmed">(empty)</Text>;
  return (
    <Code block c={color} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
      {text}
    </Code>
  );
}

interface Column {
  label: string;
  field: 'before' | 'after';
  color?: string;
}

// Changed node: only changed fields, both sides. Otherwise every set field of the one existing side
function tableData(status: NodeDiffStatus | undefined, before?: AgentNode, after?: AgentNode): { rows: FieldChange[]; columns: Column[] } {
  if (status === 'changed' && before && after) {
    return {
      rows: changedFields(before, after),
      columns: [{ label: 'Snapshot', field: 'before', color: 'red' }, { label: 'Current', field: 'after', color: 'green' }],
    };
  }
  const node = after ?? before;
  const fields = node ? nodeFields(node) : {};
  const field = after ? 'after' : 'before';
  return {
    rows: Object.entries(fields)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => ({ key, before: value, after: value })),
    columns: [{
      label: status === 'added' ? 'Current' : status === 'removed' ? 'Snapshot' : 'Value',
      field,
      color: status === 'added' ? 'green' : status === 'removed' ? 'red' : undefined,
    }],
  };
}

interface NodeDiffModalProps {
  nodeId: string | null;
  status?: NodeDiffStatus;
  before?: AgentNode;
  after?: AgentNode;
  onClose: () => void;
}

export function NodeDiffModal({ nodeId, status, before, after, onClose }: NodeDiffModalProps) {
  const isMobile = useMediaQuery('(max-width: 768px)');
  const { rows, columns } = tableData(status, before, after);

  return (
    <Modal
      opened={!!nodeId}
      onClose={onClose}
      title={
        <Group gap="xs">
          <Text fw={600}>{nodeId}</Text>
          {status && <Badge size="sm" variant="light" color={STATUS_COLORS[status]}>{status}</Badge>}
        </Group>
      }
      size="xl"
      centered
      fullScreen={isMobile}
      // Full viewport height so the window doesn't jump between nodes with more or fewer changes
      styles={isMobile ? undefined : {
        content: { height: 'calc(100dvh - 2 * var(--modal-y-offset))', display: 'flex', flexDirection: 'column' },
        body: { flex: 1, minHeight: 0, overflowY: 'auto' },
      }}
    >
      <Table h="100%" withTableBorder withColumnBorders verticalSpacing="xs" layout="fixed">
        <Table.Thead>
          <Table.Tr h={1}>
            <Table.Th w={140}>Field</Table.Th>
            {columns.map((column) => <Table.Th key={column.label}>{column.label}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {/* Every row but the last keeps its content height - the last one stretches to the bottom */}
          {rows.map((row, index) => (
            <Table.Tr key={row.key} h={index < rows.length - 1 ? 1 : undefined} style={{ verticalAlign: 'top' }}>
              <Table.Td><Text size="sm" fw={600}>{row.key}</Text></Table.Td>
              {columns.map((column) => (
                <Table.Td key={column.label}><ValueCell value={row[column.field]} color={column.color} /></Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Modal>
  );
}
