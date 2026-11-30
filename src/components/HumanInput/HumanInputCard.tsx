import { useState } from 'react';
import { Alert, Box, Button, Group, Paper, Radio, Stack, Text, Textarea } from '@mantine/core';
import { runsApi, ApiError } from '../../api';
import type { HumanInputRequest } from '../../types';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { WAITING_RUNS_CHANGED_EVENT } from '../../layout/useWaitingRunsCount';

interface HumanInputCardProps {
  runId: string;
  request: HumanInputRequest;
  // Answer accepted - the run goes on
  onAnswered?: (nodeId: string) => void;
  // 409 - someone else answered first; the caller reloads what it shows
  onAlreadyAnswered?: (nodeId: string) => void;
  // Shown left of Send (e.g. Stop)
  actions?: React.ReactNode;
  // false - no border / padding, when placed inside another panel
  withFrame?: boolean;
}

/**
 * Question of a paused `human` node: prompt, a list of choices to pick from (or a free-form answer
 * without choices) and an optional note sent as data.note.
 */
export function HumanInputCard({ runId, request, onAnswered, onAlreadyAnswered, actions, withFrame = true }: HumanInputCardProps) {
  const [note, setNote] = useState('');
  const [answer, setAnswer] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const hasChoices = !!request.choices?.length;

  const submit = async () => {
    const trimmedNote = note.trim();
    const data = hasChoices
      ? trimmedNote ? { note: trimmedNote } : undefined
      : { answer: answer.trim(), ...(trimmedNote ? { note: trimmedNote } : {}) };
    setSubmitting(true);
    setError('');
    try {
      await runsApi.submitHumanInput(runId, request.nodeId, { choice: hasChoices ? choice ?? undefined : undefined, data });
      window.dispatchEvent(new CustomEvent(WAITING_RUNS_CHANGED_EVENT));
      onAnswered?.(request.nodeId);
    } 
    catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        window.dispatchEvent(new CustomEvent(WAITING_RUNS_CHANGED_EVENT));
        onAlreadyAnswered?.(request.nodeId);
        setError('Already answered');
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
      style={withFrame ? { borderColor: 'var(--mantine-color-yellow-filled)' } : undefined}
    >
      <Stack gap="xs">
        <Group gap={6} wrap="nowrap">
          <Text size="xs" c="dimmed" fw={500}>Waiting for input · {request.nodeId}</Text>
        </Group>
        <Box fz="sm">
          <MarkdownRenderer>{request.prompt}</MarkdownRenderer>
        </Box>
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
          key={request.nodeId}
          request={request}
          actions={index === requests.length - 1 ? actions : undefined}
          {...props}
        />
      ))}
    </Stack>
  );
}
