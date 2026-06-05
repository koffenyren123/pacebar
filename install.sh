#!/usr/bin/env bash
#
# PaceBar installer.
#
#   bash install.sh                  # copy the runtime into ~/.pacebar
#   bash install.sh --statusline     # also wire the statusline into ~/.claude/settings.json
#                                     #   (refuses if a statusLine already exists)
#   bash install.sh --statusline --force   # replace an existing statusLine (backs it up first)
#
# Safe by default: it never overwrites an existing statusLine without --force, and it
# always backs up settings.json before touching it.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACE_HOME="$HOME/.pacebar"
SETTINGS="$HOME/.claude/settings.json"

WANT_STATUSLINE=0
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --statusline) WANT_STATUSLINE=1 ;;
    --force) FORCE=1 ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

echo "PaceBar: installing runtime into $PACE_HOME"
mkdir -p "$PACE_HOME/lib" "$PACE_HOME/state"
cp "$SCRIPT_DIR/scripts/pace.js" "$PACE_HOME/pace.js"
cp "$SCRIPT_DIR/scripts/statusline.js" "$PACE_HOME/statusline.js"
cp "$SCRIPT_DIR/scripts/lib/core.js" "$PACE_HOME/lib/core.js"
echo "PaceBar: runtime copied."

if [ "$WANT_STATUSLINE" -eq 0 ]; then
  cat <<EOF

Runtime installed. To show the bar, add this to $SETTINGS:

  "statusLine": { "type": "command", "command": "node $PACE_HOME/statusline.js" }

…or re-run:  bash install.sh --statusline
EOF
  exit 0
fi

# --- Wire the statusline into settings.json (safely) ------------------------
FORCE="$FORCE" PACE_HOME="$PACE_HOME" SETTINGS="$SETTINGS" node <<'NODE'
const fs = require('fs');
const path = require('path');
const settingsPath = process.env.SETTINGS;
const paceHome = process.env.PACE_HOME;
const force = process.env.FORCE === '1';

let settings = {};
try { settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8')); } catch (_) {}

if (settings.statusLine && !force) {
  console.error('PaceBar: a statusLine already exists in ' + settingsPath + '.');
  console.error('  Existing: ' + JSON.stringify(settings.statusLine));
  console.error('  Re-run with --force to replace it (it will be backed up), or chain it manually.');
  process.exit(2);
}

fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
if (fs.existsSync(settingsPath)) {
  fs.copyFileSync(settingsPath, settingsPath + '.pacebar-backup');
  console.log('PaceBar: backed up settings to ' + settingsPath + '.pacebar-backup');
}
settings.statusLine = { type: 'command', command: 'node ' + path.join(paceHome, 'statusline.js') };
fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
console.log('PaceBar: statusLine configured in ' + settingsPath);
NODE

echo "PaceBar: done. Start a new Claude Code session to see the bar."
