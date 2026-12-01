import { useState } from 'react';
import { Alert, Box, Button, Group, Paper, Radio, Stack, Text, Textarea } from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';
import { runsApi, ApiError } from '../../api';
import { getHumanInputSource, type HumanInputRequest } from '../../types';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { WAITING_RUNS_CHANGED_EVENT } from '../../layout/useWaitingRunsCount';

interface HumanInputCardProps {
  // Top-level run - nested requests are answered there too
  runId: string;
  request: HumanInputRequest;
  // Answer accepted - the run goes on
  onAnswered?: (requestId: string) => void;
  // 409 - not answerable any more (answered elsewhere, cancelled, finished); the caller reloads what it shows
  onAlreadyAnswered?: (requestId: string) => void;
  // Show the request without the answer form (waiting sub-agent run)
  readOnly?: boolean;
  // Shown left of Send (e.g. Stop)
  actions?: React.ReactNode;
  // false - no border / padding, when placed inside another panel
  withFrame?: boolean;
}

/**
 * Question of a paused `human` node: prompt, a list of choices to pick from (or a free-form answer
 * without choices) and an optional note sent as data.note.
 */
export function HumanInputCard({ runId, request, onAnswered, onAlreadyAnswered, readOnly, actions, withFrame = true }: HumanInputCardProps) {
  const source = getHumanInputSource(request);
  const [note, setNote] = useState('');
  const [answer, setAnswer] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  // Prompt box height set by dragging its corner, shared by all cards
  const [promptHeight, setPromptHeight] = useLocalStorage<number | null>({
    key: 'human-input-prompt-height',
    defaultValue: null,
  });
  const hasChoices = !!request.choices?.length;

  const handlePromptMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // unlock max height only when the resize handle (bottom-right corner) is grabbed
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    if (e.clientX > rect.right - 16 && e.clientY > rect.bottom - 16) {
      setPromptHeight(Math.round(rect.height));
      // save the dragged height when the drag ends
      window.addEventListener('mouseup', () => setPromptHeight(el.offsetHeight), { once: true });
    }
  };

  const submit = async () => {
    const trimmedNote = note.trim();
    const data = hasChoices
      ? trimmedNote 
        ? { note: trimmedNote } 
        : undefined
      : { answer: answer.trim(), ...(trimmedNote 
        ? { note: trimmedNote } 
        : {}) };
    setSubmitting(true);
    setError('');
    try {
      await runsApi.submitHumanInput(runId, request.id, { choice: hasChoices 
          ? choice ?? undefined 
          : undefined, data 
        });
      window.dispatchEvent(new CustomEvent(WAITING_RUNS_CHANGED_EVENT));
      onAnswered?.(request.id);
    } 
    catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        window.dispatchEvent(new CustomEvent(WAITING_RUNS_CHANGED_EVENT));
        onAlreadyAnswered?.(request.id);
        setError(err.message || 'This question can no longer be answered');
      } 
      else {
        setError(err instanceof Error ? err.message : 'Failed to send the answer');
      }
    } 
    finally {
      setSubmitting(false);
    }
  };

  return (
    <Paper
      withBorder={withFrame}
      radius="lg"
      p={withFrame ? 'sm' : 0}
      bg={withFrame ? undefined : 'transparent'}
    >
      <Stack gap="xs">
        <Group gap={6} wrap="nowrap">
          <Text size="xs" c="yellow" fw={500}>
            Waiting for input · {source ? `${source} › ${request.nodeId}` : request.nodeId}
          </Text>
        </Group>
        <Box
          fz="sm"
          h={promptHeight ?? undefined}
          mah={promptHeight ? '70vh' : 240}
          style={{ overflowY: 'auto', resize: 'vertical' }}
          onMouseDown={handlePromptMouseDown}
        >
          <MarkdownRenderer>{request.prompt}</MarkdownRenderer>
        </Box>
        {!readOnly && (
        <>
        {hasChoices ? (
          <Radio.Group value={choice} onChange={setChoice}>
            <Stack gap={4}>
              {request.choices!.map((option) => (
                <Radio.Card key={option} value={option} radius="md" p="xs" disabled={submitting}>
                  <Group gap="xs" wrap="nowrap">
                    <Radio.Indicator size="xs" />
                    <Text size="sm">{option}</Text>
                  </Group>
                </Radio.Card>
              ))}
            </Stack>
          </Radio.Group>
        ) : (
          <Textarea
            size="xs"
            placeholder="Your answer"
            autosize
            minRows={2}
            maxRows={8}
            value={answer}
            onChange={(e) => setAnswer(e.currentTarget.value)}
          />
        )}
        <Textarea
          size="xs"
          placeholder="Note (optional)"
          autosize
          minRows={1}
          maxRows={4}
          value={note}
          onChange={(e) => setNote(e.currentTarget.value)}
        />
        {error && (
          <Alert color="red" variant="light" p="xs">
            <Text size="xs">{error}</Text>
          </Alert>
        )}
        <Group justify="flex-end" gap="xs">
          {actions}
          <Button size="xs" loading={submitting} disabled={hasChoices ? !choice : !answer.trim()} onClick={submit}>
            Send
          </Button>
        </Group>
        </>
        )}
      </Stack>
    </Paper>
  );
}

interface HumanInputListProps extends Omit<HumanInputCardProps, 'request'> {
  requests: HumanInputRequest[];
}

// All open requests of a run (parallel human nodes); actions go to the last card only
export function HumanInputList({ requests, actions, ...props }: HumanInputListProps) {
  return (
    <Stack gap="xs">
      {requests.map((request, index) => (
        <HumanInputCard
          key={request.id}
          request={request}
          actions={index === requests.length - 1 ? actions : undefined}
          {...props}
        />
      ))}
    </Stack>
  );
}
