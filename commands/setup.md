---
description: Finish PaceBar setup — install the runtime and wire the statusline into settings.json
allowed-tools: Bash(node:*), Bash(bash:*), Bash(cat:*), Bash(~/.pacebar/pace.js:*), Read, Edit
---

Finish installing **PaceBar**. The plugin's hooks already mirror the runtime into
`~/.pacebar` on session start, but the statusline must be registered in the user's
own `settings.json` (a plugin cannot do that itself).

Do this carefully — **do not clobber an existing custom statusline**:

1. Check whether `~/.claude/settings.json` already has a `statusLine` entry:

   ```bash
   node -e "try{const s=require(require('os').homedir()+'/.claude/settings.json');console.log(JSON.stringify(s.statusLine||null))}catch(e){console.log('NONE')}"
   ```

2. **If it prints `null` or `NONE`** (no existing statusline): wire PaceBar in directly:

   ```bash
   bash "${CLAUDE_PLUGIN_ROOT}/install.sh" --statusline
   ```

3. **If a statusline already exists**: STOP and tell the user. Do not overwrite it.
   Offer them two options and let them choose:
   - **Replace** it with PaceBar (their old command is backed up to
     `~/.claude/settings.json.pacebar-backup`): run `bash "${CLAUDE_PLUGIN_ROOT}/install.sh" --statusline --force`
   - **Keep both** — chain PaceBar after their existing statusline. To do this, create a
     small wrapper at `~/.pacebar/wrap.sh` that runs their original command, prints its
     output, then prints the PaceBar line on a second row, and point `statusLine.command`
     at the wrapper. Show them the exact wrapper before writing it.

4. Confirm the install copied the runtime:

   ```bash
   node ~/.pacebar/pace.js status
   ```

Then tell the user to start a fresh Claude Code session (or run `/pacebar:focus`) to see the bar.
