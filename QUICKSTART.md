# Opnamt Quick Start

## Zero-Config Local Setup

Opnamt is designed to run locally without any environment variables or complex configuration. Just install and run.

### Prerequisites

- **Node.js 22+** (required)
- **pnpm** (recommended) or npm

### Installation (from source)

```bash
# Clone the repository
git clone https://github.com/opnamt/opnamt.git
cd opnamt

# Install dependencies
pnpm install

# Build the project
pnpm build

# Build the UI (first run auto-installs UI deps)
pnpm ui:build
```

### Running Opnamt

```bash
# Interactive setup wizard (recommended for first run)
pnpm opnamt onboard

# Start the gateway (local-only by default)
pnpm opnamt gateway

# Or run in development mode with auto-reload
pnpm dev gateway
```

That's it! No `.env` file needed. No environment variables required.

### Default Configuration

Opnamt uses sensible defaults:

| Setting | Default |
|---------|---------|
| Config directory | `~/.opnamt/` |
| Config file | `~/.opnamt/opnamt.json` |
| Gateway port | `18789` |
| Bind address | `127.0.0.1` (localhost only) |

### First-Time Setup

When you run `pnpm opnamt onboard`, the wizard will:

1. **Configure AI provider** - Set up your Anthropic/OpenAI credentials
2. **Set up channels** - Connect WhatsApp, Telegram, Discord, etc.
3. **Configure workspace** - Set working directory for the AI agent
4. **Install daemon** (optional) - Keep gateway running in background

### Talking to the AI

```bash
# Direct CLI conversation
pnpm opnamt agent --message "Hello!"

# With extended thinking
pnpm opnamt agent --message "Help me debug this code" --thinking high

# Terminal UI mode
pnpm opnamt tui
```

### Security Model

- **Local-first**: Gateway binds to localhost (`127.0.0.1`) by default
- **No remote access**: Unless explicitly configured with `--bind lan` or `--bind all`
- **Session isolation**: Main session has full access; group chats can be sandboxed

### Next Steps

- Read the full docs: https://docs.opnamt.ai
- Join Discord: https://discord.gg/clawd
- Run `pnpm opnamt doctor` to verify your setup
