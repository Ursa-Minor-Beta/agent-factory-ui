/**
 * Single source of truth for app URLs.
 * Always build links/navigation via these helpers — never hardcode paths.
 */
export const routes = {
  home: () => '/',
  login: (redirect?: string) =>
    redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login',

  chats: (sessionId?: string) => (sessionId ? `/chats/${sessionId}` : '/chats'),

  agents: () => '/agents',
  // New chat with this agent on the Chats page (the session alone identifies its agent)
  agentChat: (agentId: string, sessionId?: string) =>
    sessionId ? `/chats/${sessionId}` : `/chats?agentId=${encodeURIComponent(agentId)}`,
  agentEditor: (agentId: string) => `/agents/${agentId}/editor`,
  newAgentEditor: (workspaceId?: string) =>
    workspaceId ? `/agents/new/editor?workspaceId=${workspaceId}` : '/agents/new/editor',

  workspaces: () => '/workspaces',
  workspaceCreate: () => '/workspaces?create=true',
  workspace: (workspaceId: string) => `/workspaces/${workspaceId}`,

  configurations: () => '/configurations',
  providers: () => '/configurations/providers',
  secrets: () => '/configurations/secrets',
  variables: () => '/configurations/variables',
  webhooks: () => '/configurations/webhooks',
  collections: () => '/configurations/collections',
  schedules: () => '/configurations/schedules',
  collectionRecords: (collectionId: string) => `/configurations/collections/${collectionId}/records`,

  monitoring: () => '/monitoring',
  sessions: () => '/monitoring/sessions',
  runs: (filters?: { scheduleId?: string; triggerType?: string }) => {
    const params = new URLSearchParams();
    if (filters?.scheduleId) params.set('scheduleId', filters.scheduleId);
    if (filters?.triggerType) params.set('triggerType', filters.triggerType);
    const query = params.toString();
    return query ? `/monitoring/runs?${query}` : '/monitoring/runs';
  },
  files: () => '/monitoring/files',

  settings: () => '/settings',
  settingsSystem: () => '/settings/system',
  settingsUsers: () => '/settings/users',
  settingsApiKeys: () => '/settings/api-keys',
} as const;
