---
summary: "CLI reference for `opnamt logs` (tail gateway logs via RPC)"
read_when:
  - You need to tail Gateway logs remotely (without SSH)
  - You want JSON log lines for tooling
title: "logs"
---

# `opnamt logs`

Tail Gateway file logs over RPC (works in remote mode).

Related:

- Logging overview: [Logging](/logging)

## Examples

```bash
opnamt logs
opnamt logs --follow
opnamt logs --json
opnamt logs --limit 500
```
