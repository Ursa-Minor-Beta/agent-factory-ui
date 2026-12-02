# Agent Factory UI

Visual platform for building and managing AI agents through a no-code/low-code interface.

> **🐳 One shot Docker Deployment:** For a complete deployment with both API and UI, see [agent-factory-docker-api-ui](https://github.com/Ursa-Minor-Beta/agent-factory-docker-api-ui).

## Features

- **Node Graph Workflows** - Visual drag-and-drop editor with 12 node types (LLM, HTTP, JS, branch, sub-agent, human approval, memory store/search/update/delete), draggable edge bends, undo/redo, editing the agent as JSON with changes applied to the canvas, disabling nodes without deleting them (`D` toggles the selection), ready-made templates, and `{{node:/secret:/var:}}` reference suggestions in text and JSON fields
- **Agent Builder** - Chat with a builder agent that designs whole multi-agent systems with memory: it reads, adds, edits and removes nodes on the canvas, names the agent, assigns a workspace, saves and test-runs it. Any agent can be picked as the builder; earlier build sessions can be reopened from history
- **Composable Agents** - Agents can call other agents as sub-workflows or llm-tools
- **Webhooks** - Start agent runs from external HTTP POSTs, with optional JS handlers (Slack, GitHub, Telegram templates) to verify, filter and reshape requests and a built-in test panel; manage them from the agent editor, a Webhooks page and workspace pages
- **Agent Relations Graph** - Agents list graph mode (all agents or one workspace) and an editor tab showing which agents call which; drag agents and workspace frames to arrange the layout (saved, with reset), right-click an agent for its actions
- **Agents Table View** - Switch the agents list between cards and a sortable, filterable table
- **Run in Editor** - Run the agent from the editor with saved inputs, live node status and an animated step-by-step replay on the canvas
- **Multi-Provider LLM** - Provider presets loaded from the backend (OpenAI, Anthropic, Ollama, and any OpenAI-compatible endpoint), global or per-workspace, with a default per provider type
- **Memory & Collections** - Structured storage with semantic search and JSON export/import of collection records
- **Streaming Chat** - Real-time SSE streaming with session management, tool call display, message queueing while a run is active, reconnecting to a running or waiting run after a page refresh, and failed or stopped runs kept in history with their tool calls (failed ones with a run link)
- **Chats** - All chat sessions across agents on one page, newest first, filterable by agent and loaded on scroll; a new chat picks its agent, preselected when opened from an agent
- **Human in the Loop** - Human nodes pause a run until someone answers: approve with a choice or a free-form answer plus an optional note, from the chat bubble, run details or the editor Run tab, with a count of waiting runs in the navigation and a runs filter; waiting runs can be cancelled
- **Agent Version History** - Browse previous versions of an agent in the editor History tab, compare one with the current agent on two canvases (added, removed and changed nodes highlighted, click a node for a field-by-field diff) and restore it (the current state is kept as a version)
- **GitHub Sync** - Clone/Link agents to repos with push/pull support via a GitHub provider, and compare any commit with the current agent before loading it
- **Export/Import** - Export agents with their dependencies, or whole workspaces with all their agents, to JSON packages and import them into a new or existing workspace
- **Schedules** - Run agents automatically on a repeating calendar (down to every 10 seconds), once at a set time, or every N minutes/hours/days, with next-run preview, run now, pause, failure auto-stop, incognito or chat-session runs, and per-schedule run history; manage them on the Schedules page, in the agent editor, and in workspaces
- **Execution Monitoring** - Run tracking with node-level timing, logs, tool calls, LLM token usage, child run tree, and what triggered each run (chat, API, schedule, webhook, agent node, tool call) with filtering by trigger; filter, sort and page the run list, with total token usage per run; agents can opt into minimal run logging that stores only statuses, timing and usage
- **Encrypted Secrets** - Secure credential storage (AES-256-GCM)
- **Variables** - Plain-text global/workspace variables referenced via `{{var:NAME}}`
- **File Storage** - Built-in file management for agent artifacts; search by name, filter by created date and sort the list
- **Workspaces** - Organize agents and resources into isolated workspaces
- **Multi-User** - JWT auth, API keys, and role-based access (Admin/User)
- **Dark/Light Theme** - Responsive design for desktop, tablet, and mobile

## Getting Started

### Prerequisites

- Node.js 20+
- [Agent-factory](https://github.com/Ursa-Minor-Beta/agent-factory) running on `http://localhost:3000`

### Local Development

```bash
# Install dependencies
npm install

# Copy and configure environment
cp .env.example .env

# Start development server
npm run dev
```

The app will be available at `http://localhost:5173`

#### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_URL` | Backend API URL | `http://localhost:3000` |
| `VITE_APP_NAME` | Application name | `Agent Factory` |

### Docker

```bash
# Copy and configure environment
cp .env.example .env

# Build and run
docker compose up -d --build

# View logs
docker compose logs -f

# Stop
docker compose down
```

The app will be available at `http://localhost:8080`

> **Note:** `VITE_*` variables are embedded at build time. After changing them in `.env`, you must rebuild with `--build`.

## License

Apache 2.0 — see [LICENSE](LICENSE).
