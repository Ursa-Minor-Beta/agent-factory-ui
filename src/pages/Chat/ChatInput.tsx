import { useState, useRef, useEffect, useMemo } from 'react';
import { Box, Card, Stack, Group, ActionIcon, Button, useMantineColorScheme, Tooltip } from '@mantine/core';
import { useDebouncedCallback, useLocalStorage } from '@mantine/hooks';
import { IconSend, IconChevronDown, IconPlayerPlay, IconPlayerStop, IconChevronUp } from '@tabler/icons-react';
import type { ChatInputProps } from './types';
import { AgentInputField } from './AgentInputField';
import { HumanInputList } from '../../components/HumanInput';
import { buildAgentInput, hasMissingRequired, isRequiredField } from './models/agentInput';

const LS_OPTIONAL_FIELDS_KEY = 'chat-optional-fields-open';
const DRAFT_DEBOUNCE_MS = 3000;

export function ChatInput({ onSend, sending, inputSchema, draftKey, isMobile, onCancel, onHeightChange, waiting }: ChatInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { colorScheme } = useMantineColorScheme();
  const glassBg = colorScheme === 'dark' ? 'rgba(28, 28, 34, 0.85)' : 'rgba(255, 255, 255, 0.85)';

  // Report height changes via ResizeObserver
  useEffect(() => {
    if (!containerRef.current || !onHeightChange) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        onHeightChange(entry.contentRect.height);
      }
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [onHeightChange]);

  const fields = useMemo(() => Object.entries(inputSchema), [inputSchema]);
  const fieldKeys = useMemo(() => new Set(fields.map(([k]) => k)), [fields]);
  // Field is truly required only if required=true AND no default value
  const requiredFields = useMemo(() => fields.filter(([, schema]) => isRequiredField(schema)), [fields]);
  const optionalFields = useMemo(() => fields.filter(([, schema]) => !isRequiredField(schema)), [fields]);
  const hasNoInputs = fields.length === 0;

  const isSingleField = fields.length === 1;
  const hasOptionalFields = optionalFields.length > 0;

  // Track values for each field
  const [values, setValues] = useState<Record<string, string>>({});
  const [optionalOpen, setOptionalOpen] = useLocalStorage({
    key: LS_OPTIONAL_FIELDS_KEY,
    defaultValue: false,
    getInitialValueInEffect: false,
  });
  const toggleOptionalOpen = () => setOptionalOpen((prev) => !prev);

  // Debounced save to localStorage
  const saveDraft = useDebouncedCallback((draft: Record<string, string>) => {
    const hasContent = Object.values(draft).some((v) => v.trim());
    if (hasContent) {
      localStorage.setItem(draftKey, JSON.stringify(draft));
    } else {
      localStorage.removeItem(draftKey);
    }
  }, DRAFT_DEBOUNCE_MS);

  // Clear draft from localStorage
  const clearDraft = () => {
    localStorage.removeItem(draftKey);
    saveDraft.cancel();
  };

  // Flush draft on blur (save immediately)
  const flushDraft = () => {
    saveDraft.flush();
  };

  // Load draft on mount or when draftKey/schema changes
  // Only load fields that exist in current schema
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, string>;
        // Filter to only include fields in current schema
        const filtered: Record<string, string> = {};
        for (const [key, value] of Object.entries(parsed)) {
          if (fieldKeys.has(key)) {
            filtered[key] = value;
          }
        }
        setValues(filtered);
      } else {
        setValues({});
      }
    } catch {
      setValues({});
    }
  }, [draftKey, fieldKeys]);

  const handleChange = (field: string, value: string) => {
    setValues((prev) => {
      const updated = { ...prev, [field]: value };
      saveDraft(updated);
      return updated;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = () => {
    if (hasMissingRequired(inputSchema, values)) return;
    onSend(buildAgentInput(inputSchema, values));
    setValues({});
    clearDraft();
  };

  const hasRequiredContent = !hasMissingRequired(inputSchema, values);
  const hasAnyContent = Object.values(values).some((v) => !!v.trim());

  const renderField = (key: string, schema: (typeof fields)[number][1]) => (
    <AgentInputField
      key={key}
      fieldKey={key}
      schema={schema}
      value={values[key] || ''}
      onChange={handleChange}
      withLabel={!isSingleField}
      onKeyDown={handleKeyDown}
      onBlur={flushDraft}
      minRows={isSingleField ? 2 : 1}
      maxRows={6}
    />
  );

  return (
    <Box
      ref={containerRef}
      style={{
        position: 'absolute',
        bottom: 'var(--app-shell-padding)',
        left: isMobile ? 0 : 'var(--app-shell-padding)',
        right: 0,
        zIndex: 10,
        pointerEvents: 'none',
      }}
    >
      <Card
        p="sm"
        radius="lg"
        mr="lg"
        style={{
          backgroundColor: glassBg,
          backdropFilter: 'blur(12px)',
          border: '1px solid var(--mantine-color-default-border)',
          pointerEvents: 'auto',
        }}
      >
        {waiting ? (
          <HumanInputList
            runId={waiting.runId}
            requests={waiting.requests}
            onAnswered={waiting.onAnswered}
            onAlreadyAnswered={waiting.onAnswered}
            withFrame={false}
            actions={
              <Button size="xs" variant="default" leftSection={<IconPlayerStop size={14} />} onClick={onCancel}>
                Stop
              </Button>
            }
          />
        ) : hasNoInputs ? (
          <Group justify="center">
            {sending ? (
              <Button
                leftSection={<IconPlayerStop size={18} />}
                onClick={onCancel}
              >
                Stop
              </Button>
            ) : (
              <Button
                leftSection={<IconPlayerPlay size={18} />}
                onClick={handleSend}
              >
                Run
              </Button>
            )}
          </Group>
        ) : (
          <Group align="flex-end" gap="sm" wrap="nowrap">
            {/* Expand toggle for optional fields */}
            {hasOptionalFields && (
              <Tooltip label='Show/hide optional fields'>
                <ActionIcon 
                    variant="subtle" 
                    size="sm"
                    style={{ alignSelf: 'start' }}
                    onClick={toggleOptionalOpen}
                    >
                  {optionalOpen ? <IconChevronDown size={18} /> : <IconChevronUp size={18} />}
                </ActionIcon>
              </Tooltip>
            )}

            {/* Required fields */}
            <Stack gap="xs" style={{ flex: 1 }}>

              {/* Optional fields - collapsible, shown above when expanded */}
              {hasOptionalFields && optionalOpen && (
                <Stack gap="xs" pb="xs">
                  {optionalFields.map(([key, schema]) => renderField(key, schema))}
                </Stack>
              )}

              {requiredFields.map(([key, schema]) => renderField(key, schema))}
            </Stack>

            {/* Stop while running with empty input; otherwise Send (queued while running) */}
            {sending && !hasAnyContent ? (
              <ActionIcon
                size="lg"
                variant="filled"
                onClick={onCancel}
                title="Stop"
              >
                <IconPlayerStop size={18} />
              </ActionIcon>
            ) : (
              <ActionIcon
                size="lg"
                variant="filled"
                onClick={handleSend}
                disabled={!hasRequiredContent}
                title={sending ? 'Send after current run' : isSingleField ? 'Press Enter to send' : 'Fill required fields'}
              >
                <IconSend size={18} />
              </ActionIcon>
            )}
          </Group>
        )}
      </Card>
    </Box>
  );
}
