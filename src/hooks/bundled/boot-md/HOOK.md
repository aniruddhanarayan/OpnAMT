---
name: boot-md
description: "Run BOOT.md on gateway startup"
homepage: https://docs.opnamt.ai/hooks#boot-md
metadata:
  {
    "opnamt":
      {
        "emoji": "🚀",
        "events": ["gateway:startup"],
        "requires": { "config": ["workspace.dir"] },
        "install": [{ "id": "bundled", "kind": "bundled", "label": "Bundled with Opnamt" }],
      },
  }
---

# Boot Checklist Hook

Runs `BOOT.md` every time the gateway starts, if the file exists in the workspace.
