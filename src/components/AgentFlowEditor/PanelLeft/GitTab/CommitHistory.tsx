import { Text, Stack, Loader, Timeline, Group, ActionIcon, Tooltip, Anchor, Alert } from '@mantine/core';
import { IconGitCommit, IconCloudUpload, IconCloudDownload, IconEdit, IconAlertCircle, IconEye } from '@tabler/icons-react';
import { GitHubSyncStatus } from '../../../../types/github';

interface GitHubCommit {
  sha: string;
  message: string;
  date: string;
  author: string;
}

interface CommitHistoryProps {
  commits: GitHubCommit[];
  loading: boolean;
  status?: string;
  currentCommitSha?: string | null;
  pullingCommit?: string | null;
  onPullCommit?: (sha: string) => void;
  onPreviewCommit?: (commit: GitHubCommit) => void;
  repository?: string;
  publicRepo?: boolean;
  error?: string | null;
}

export function CommitHistory({ commits, loading, status, currentCommitSha, pullingCommit, onPullCommit, onPreviewCommit, repository, publicRepo, error }: CommitHistoryProps) {
  const getCommitUrl = (sha: string) => {
    if (!repository) return null;
    return `https://github.com/${repository}/commit/${sha}`;
  };
  const hasUnpushedChanges = status === GitHubSyncStatus.LOCAL_AHEAD;

  return (
    <>
      {error ? (
        <Alert color="red" icon={<IconAlertCircle size={16} />} p="xs">
          {error}
        </Alert>
      ) : loading ? (
        <Stack align="center" py="md">
          <Loader size="sm" />
          <Text size="xs" c="dimmed">Loading commits...</Text>
        </Stack>
      ) : commits.length === 0 && !hasUnpushedChanges ? (
        <Text size="xs" c="dimmed">No commits found</Text>
      ) : (
        <Timeline active={hasUnpushedChanges ? 0 : -1} bulletSize={20} lineWidth={2}>
          {hasUnpushedChanges && (
            <Timeline.Item
              bullet={publicRepo ? <IconEdit size={12} /> : <IconCloudUpload size={12} />}
              color="orange"
              title={
                <Text size="xs" c="orange" fw={500}>
                  {publicRepo ? 'Local changes' : 'Unpushed local changes'}
                </Text>
              }
            >
              <Text size="xs" c="dimmed" mt={4}>
                {publicRepo ? 'Local changes are not synced with the repository' : 'Push to sync with remote'}
              </Text>
            </Timeline.Item>
          )}
          {commits.slice(0, 10).map((commit) => {
            const isCurrent = currentCommitSha === commit.sha && !hasUnpushedChanges;
            return (
              <Timeline.Item
                key={commit.sha}
                bullet={<IconGitCommit size={12} />}
                color={isCurrent ? 'teal' : undefined}
                title={
                  <Group gap="xs" justify="space-between" align="flex-start" wrap="nowrap">
                    <Text size="xs" lineClamp={1} c={isCurrent ? 'teal' : undefined} fw={isCurrent ? 500 : undefined} style={{ flex: 1, minWidth: 0 }}>
                      {commit.message}
                    </Text>
                    {isCurrent && (
                      <Text size="xs" c="teal" style={{ flexShrink: 0 }}>
                        current
                      </Text>
                    )}
                    {!isCurrent && onPreviewCommit && (
                      <Tooltip label="Preview changes">
                        <ActionIcon size="xs" variant="subtle" onClick={() => onPreviewCommit(commit)} style={{ flexShrink: 0 }}>
                          <IconEye size={14} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {!isCurrent && onPullCommit && (
                      <Tooltip label="Load this version">
                        <ActionIcon
                          size="xs"
                          variant="subtle"
                          loading={pullingCommit === commit.sha}
                          onClick={() => onPullCommit(commit.sha)}
                          style={{ flexShrink: 0 }}
                        >
                          <IconCloudDownload size={14} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Group>
                }
              >
                <Group gap="xs" mt={4} justify="space-between" align="flex-start">
                  <Stack gap={4}>
                    {getCommitUrl(commit.sha) ? (
                      <Anchor href={getCommitUrl(commit.sha)!} target="_blank" size="xs" ff="monospace">
                        {commit.sha.substring(0, 7)}
                      </Anchor>
                    ) : (
                      <Text size="xs" c="dimmed" ff="monospace">
                        {commit.sha.substring(0, 7)}
                      </Text>
                    )}
                    <Text size="xs" c="dimmed">
                      {commit.author}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {new Date(commit.date).toLocaleString()}
                    </Text>
                  </Stack>
                </Group>
              </Timeline.Item>
            );
          })}
        </Timeline>
      )}

      {commits.length > 10 && (
        <Text size="xs" c="dimmed" mt="xs">
          Showing 10 of {commits.length} commits
        </Text>
      )}
    </>
  );
}
