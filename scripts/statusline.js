#!/usr/bin/env node
'use strict';

/**
 * PaceBar statusline.
 *
 * Configured from the user's settings.json:
 *   { "statusLine": { "type": "command", "command": "node ~/.pacebar/statusline.js" } }
 *
 * Receives the session JSON on stdin and prints a single colored line: the 0→100
 * bar for the current project. Must be fast and must never crash the status area —
 * any failure degrades to an empty line.
 */

const fs = require('fs');
const core = require('./lib/core');

function main() {
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch (_) {
    /* no/invalid stdin — fall through to env-based resolution */
  }
  const hint = (data.workspace && data.workspace.project_dir) || data.cwd;
  const root = core.resolveProjectRoot(hint);
  process.stdout.write(core.render(core.loadState(root)));
}

try {
  main();
} catch (_) {
  process.stdout.write('');
}
