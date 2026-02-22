---
summary: "Uninstall Opnamt completely (CLI, service, state, workspace)"
read_when:
  - You want to remove Opnamt from a machine
  - The gateway service is still running after uninstall
title: "Uninstall"
---

# Uninstall

Two paths:

- **Easy path** if `opnamt` is still installed.
- **Manual service removal** if the CLI is gone but the service is still running.

## Easy path (CLI still installed)

Recommended: use the built-in uninstaller:

```bash
opnamt uninstall
```

Non-interactive (automation / npx):

```bash
opnamt uninstall --all --yes --non-interactive
npx -y opnamt uninstall --all --yes --non-interactive
```

Manual steps (same result):

1. Stop the gateway service:

```bash
opnamt gateway stop
```

2. Uninstall the gateway service (launchd/systemd/schtasks):

```bash
opnamt gateway uninstall
```

3. Delete state + config:

```bash
rm -rf "${OPNAMT_STATE_DIR:-$HOME/.opnamt}"
```

If you set `OPNAMT_CONFIG_PATH` to a custom location outside the state dir, delete that file too.

4. Delete your workspace (optional, removes agent files):

```bash
rm -rf ~/.opnamt/workspace
```

5. Remove the CLI install (pick the one you used):

```bash
npm rm -g opnamt
pnpm remove -g opnamt
bun remove -g opnamt
```

6. If you installed the macOS app:

```bash
rm -rf /Applications/Opnamt.app
```

Notes:

- If you used profiles (`--profile` / `OPNAMT_PROFILE`), repeat step 3 for each state dir (defaults are `~/.opnamt-<profile>`).
- In remote mode, the state dir lives on the **gateway host**, so run steps 1-4 there too.

## Manual service removal (CLI not installed)

Use this if the gateway service keeps running but `opnamt` is missing.

### macOS (launchd)

Default label is `bot.molt.gateway` (or `bot.molt.<profile>`; legacy `com.opnamt.*` may still exist):

```bash
launchctl bootout gui/$UID/bot.molt.gateway
rm -f ~/Library/LaunchAgents/bot.molt.gateway.plist
```

If you used a profile, replace the label and plist name with `bot.molt.<profile>`. Remove any legacy `com.opnamt.*` plists if present.

### Linux (systemd user unit)

Default unit name is `opnamt-gateway.service` (or `opnamt-gateway-<profile>.service`):

```bash
systemctl --user disable --now opnamt-gateway.service
rm -f ~/.config/systemd/user/opnamt-gateway.service
systemctl --user daemon-reload
```

### Windows (Scheduled Task)

Default task name is `Opnamt Gateway` (or `Opnamt Gateway (<profile>)`).
The task script lives under your state dir.

```powershell
schtasks /Delete /F /TN "Opnamt Gateway"
Remove-Item -Force "$env:USERPROFILE\.opnamt\gateway.cmd"
```

If you used a profile, delete the matching task name and `~\.opnamt-<profile>\gateway.cmd`.

## Normal install vs source checkout

### Normal install (install.sh / npm / pnpm / bun)

If you used `https://opnamt.ai/install.sh` or `install.ps1`, the CLI was installed with `npm install -g opnamt@latest`.
Remove it with `npm rm -g opnamt` (or `pnpm remove -g` / `bun remove -g` if you installed that way).

### Source checkout (git clone)

If you run from a repo checkout (`git clone` + `opnamt ...` / `bun run opnamt ...`):

1. Uninstall the gateway service **before** deleting the repo (use the easy path above or manual service removal).
2. Delete the repo directory.
3. Remove state + workspace as shown above.
