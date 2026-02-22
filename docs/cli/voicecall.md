---
summary: "CLI reference for `opnamt voicecall` (voice-call plugin command surface)"
read_when:
  - You use the voice-call plugin and want the CLI entry points
  - You want quick examples for `voicecall call|continue|status|tail|expose`
title: "voicecall"
---

# `opnamt voicecall`

`voicecall` is a plugin-provided command. It only appears if the voice-call plugin is installed and enabled.

Primary doc:

- Voice-call plugin: [Voice Call](/plugins/voice-call)

## Common commands

```bash
opnamt voicecall status --call-id <id>
opnamt voicecall call --to "+15555550123" --message "Hello" --mode notify
opnamt voicecall continue --call-id <id> --message "Any questions?"
opnamt voicecall end --call-id <id>
```

## Exposing webhooks (Tailscale)

```bash
opnamt voicecall expose --mode serve
opnamt voicecall expose --mode funnel
opnamt voicecall unexpose
```

Security note: only expose the webhook endpoint to networks you trust. Prefer Tailscale Serve over Funnel when possible.
