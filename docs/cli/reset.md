---
summary: "CLI reference for `opnamt reset` (reset local state/config)"
read_when:
  - You want to wipe local state while keeping the CLI installed
  - You want a dry-run of what would be removed
title: "reset"
---

# `opnamt reset`

Reset local config/state (keeps the CLI installed).

```bash
opnamt reset
opnamt reset --dry-run
opnamt reset --scope config+creds+sessions --yes --non-interactive
```
