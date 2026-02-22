---
summary: "CLI reference for `opnamt config` (get/set/unset config values)"
read_when:
  - You want to read or edit config non-interactively
title: "config"
---

# `opnamt config`

Config helpers: get/set/unset values by path. Run without a subcommand to open
the configure wizard (same as `opnamt configure`).

## Examples

```bash
opnamt config get browser.executablePath
opnamt config set browser.executablePath "/usr/bin/google-chrome"
opnamt config set agents.defaults.heartbeat.every "2h"
opnamt config set agents.list[0].tools.exec.node "node-id-or-name"
opnamt config unset tools.web.search.apiKey
```

## Paths

Paths use dot or bracket notation:

```bash
opnamt config get agents.defaults.workspace
opnamt config get agents.list[0].id
```

Use the agent list index to target a specific agent:

```bash
opnamt config get agents.list
opnamt config set agents.list[1].tools.exec.node "node-id-or-name"
```

## Values

Values are parsed as JSON5 when possible; otherwise they are treated as strings.
Use `--json` to require JSON5 parsing.

```bash
opnamt config set agents.defaults.heartbeat.every "0m"
opnamt config set gateway.port 19001 --json
opnamt config set channels.whatsapp.groups '["*"]' --json
```

Restart the gateway after edits.
