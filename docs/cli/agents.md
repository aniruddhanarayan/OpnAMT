---
summary: "CLI reference for `opnamt agents` (list/add/delete/set identity)"
read_when:
  - You want multiple isolated agents (workspaces + routing + auth)
title: "agents"
---

# `opnamt agents`

Manage isolated agents (workspaces + auth + routing).

Related:

- Multi-agent routing: [Multi-Agent Routing](/concepts/multi-agent)
- Agent workspace: [Agent workspace](/concepts/agent-workspace)

## Examples

```bash
opnamt agents list
opnamt agents add work --workspace ~/.opnamt/workspace-work
opnamt agents set-identity --workspace ~/.opnamt/workspace --from-identity
opnamt agents set-identity --agent main --avatar avatars/opnamt.png
opnamt agents delete work
```

## Identity files

Each agent workspace can include an `IDENTITY.md` at the workspace root:

- Example path: `~/.opnamt/workspace/IDENTITY.md`
- `set-identity --from-identity` reads from the workspace root (or an explicit `--identity-file`)

Avatar paths resolve relative to the workspace root.

## Set identity

`set-identity` writes fields into `agents.list[].identity`:

- `name`
- `theme`
- `emoji`
- `avatar` (workspace-relative path, http(s) URL, or data URI)

Load from `IDENTITY.md`:

```bash
opnamt agents set-identity --workspace ~/.opnamt/workspace --from-identity
```

Override fields explicitly:

```bash
opnamt agents set-identity --agent main --name "Opnamt" --emoji "🦞" --avatar avatars/opnamt.png
```

Config sample:

```json5
{
  agents: {
    list: [
      {
        id: "main",
        identity: {
          name: "Opnamt",
          theme: "space lobster",
          emoji: "🦞",
          avatar: "avatars/opnamt.png",
        },
      },
    ],
  },
}
```
