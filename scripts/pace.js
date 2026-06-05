#!/usr/bin/env node
'use strict';

/**
 * PaceBar CLI + hook handler.
 *
 *   node pace.js hook session-start     # (hook) bootstrap + inject goal/onboarding context
 *   node pace.js hook user-prompt       # (hook) inject the per-turn north-star anchor
 *   node pace.js set-goal --json '{…}'  # create/replace the goal for this project
 *   node pace.js tick --progress N --money N --aligned true|false --note "…" [--done "milestone"]
 *   node pace.js status                 # human-readable readout
 *   node pace.js render                  # print the bar (debug)
 *   node pace.js reset                   # clear the goal for this project
 *
 * State is keyed per project (git root / CLAUDE_PROJECT_DIR) under ~/.pacebar/state.
 */

const fs = require('fs');
const path = require('path');
const core = require('./lib/core');

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch (_) {
    return '';
  }
}

function parseJsonSafe(str) {
  try {
    return JSON.parse(str);
  } catch (_) {
    return {};
  }
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        out[key] = true;
      } else {
        out[key] = next;
        i++;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

function rootFromEnv(stdinData) {
  return core.resolveProjectRoot(process.env.CLAUDE_PROJECT_DIR || (stdinData && stdinData.cwd));
}

/**
 * Mirror the plugin's runtime scripts into ~/.pacebar so the statusline (referenced
 * from settings.json) and Claude's `node ~/.pacebar/pace.js …` calls always have a
 * stable, update-proof path. Best-effort: never throws into the hook.
 */
function bootstrap() {
  const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT;
  const src = pluginRoot ? path.join(pluginRoot, 'scripts') : __dirname;
  const dest = core.PACE_HOME;
  if (path.resolve(src) === path.resolve(dest)) return;
  try {
    fs.mkdirSync(path.join(dest, 'lib'), { recursive: true });
    for (const f of ['pace.js', 'statusline.js']) {
      const sp = path.join(src, f);
      if (fs.existsSync(sp)) fs.copyFileSync(sp, path.join(dest, f));
    }
    const libSrc = path.join(src, 'lib', 'core.js');
    if (fs.existsSync(libSrc)) fs.copyFileSync(libSrc, path.join(dest, 'lib', 'core.js'));
  } catch (_) {
    /* best effort — a missing mirror only means the bar is invisible until setup */
  }
}

function emitContext(eventName, text) {
  if (!text) {
    process.stdout.write('');
    return;
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: eventName, additionalContext: text },
    })
  );
}

// ---------------------------------------------------------------------------
// Hook handlers
// ---------------------------------------------------------------------------

function hookSessionStart() {
  bootstrap();
  const data = parseJsonSafe(readStdin());
  const state = core.loadState(rootFromEnv(data));
  const text =
    state && state.goal ? core.sessionContextActive(state) : core.sessionContextEmpty();
  emitContext('SessionStart', text);
}

function hookUserPrompt() {
  const data = parseJsonSafe(readStdin());
  const state = core.loadState(rootFromEnv(data));
  if (!state || !state.goal) {
    process.stdout.write('');
    return;
  }
  emitContext('UserPromptSubmit', core.promptAnchor(state));
}

// ---------------------------------------------------------------------------
// CLI commands
// ---------------------------------------------------------------------------

function toMilestones(input) {
  if (!Array.isArray(input)) {
    input = input ? String(input).split('|') : [];
  }
  return input.map((m) =>
    typeof m === 'string' ? { label: m.trim(), done: false } : { label: m.label, done: !!m.done }
  );
}

function cmdSetGoal(args) {
  const root = core.resolveProjectRoot(process.env.CLAUDE_PROJECT_DIR);
  const g = args.json
    ? parseJsonSafe(args.json)
    : {
        title: args.title,
        endGoal: args['end-goal'],
        startingPoint: args.start,
        target: args.target,
        moneyThesis: args.money,
        milestones: args.milestones,
        moneyFit: args['money-fit'],
        progress: args.progress,
      };

  const state = {
    goal: {
      title: g.title || 'Untitled goal',
      endGoal: g.endGoal || '',
      startingPoint: g.startingPoint || '',
      target: g.target || '',
      moneyThesis: g.moneyThesis || '',
      milestones: toMilestones(g.milestones || []),
      createdAt: new Date().toISOString(),
    },
    progress: core.clamp(g.progress != null ? g.progress : 0),
    moneyFit: core.clamp(g.moneyFit != null ? g.moneyFit : 70),
    aligned: g.aligned !== false,
    lastNote: 'Goal set',
    history: [],
  };
  core.saveState(root, state);
  process.stdout.write(`${core.statusText(core.loadState(root))}\n`);
}

function isValue(v) {
  return v != null && v !== true;
}

function cmdTick(args) {
  const root = core.resolveProjectRoot(process.env.CLAUDE_PROJECT_DIR);
  const state = core.loadState(root);
  if (!state || !state.goal) {
    process.stderr.write('PaceBar: no goal set for this project. Run set-goal first.\n');
    process.exit(1);
  }
  if (isValue(args.progress)) state.progress = core.clamp(args.progress);
  if (isValue(args.money)) state.moneyFit = core.clamp(args.money);
  if (isValue(args.aligned)) state.aligned = String(args.aligned) !== 'false';
  if (isValue(args.done)) {
    const needle = String(args.done).toLowerCase();
    const m = state.goal.milestones.find(
      (x) => x.label.toLowerCase() === needle || x.label.toLowerCase().includes(needle)
    );
    if (m) m.done = true;
  }
  const note = isValue(args.note) ? String(args.note) : state.lastNote;
  state.lastNote = note;
  state.history = (state.history || [])
    .concat([
      {
        at: new Date().toISOString(),
        progress: state.progress,
        moneyFit: state.moneyFit,
        aligned: state.aligned,
        note,
      },
    ])
    .slice(-50);
  core.saveState(root, state);
  process.stdout.write(`${core.statusText(core.loadState(root))}\n`);
}

function cmdStatus() {
  const root = core.resolveProjectRoot(process.env.CLAUDE_PROJECT_DIR);
  process.stdout.write(`${core.statusText(core.loadState(root))}\n`);
}

function cmdRender() {
  const root = core.resolveProjectRoot(process.env.CLAUDE_PROJECT_DIR);
  process.stdout.write(`${core.render(core.loadState(root))}\n`);
}

function cmdReset() {
  const root = core.resolveProjectRoot(process.env.CLAUDE_PROJECT_DIR);
  core.clearState(root);
  process.stdout.write('PaceBar: goal cleared for this project.\n');
}

// ---------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const args = parseArgs(argv.slice(1));

  switch (cmd) {
    case 'hook':
      if (argv[1] === 'session-start') return hookSessionStart();
      if (argv[1] === 'user-prompt') return hookUserPrompt();
      return process.stdout.write('');
    case 'set-goal':
      return cmdSetGoal(args);
    case 'tick':
      return cmdTick(args);
    case 'status':
      return cmdStatus();
    case 'render':
      return cmdRender();
    case 'reset':
      return cmdReset();
    default:
      process.stderr.write(
        'PaceBar CLI — commands: set-goal | tick | status | render | reset | hook <session-start|user-prompt>\n'
      );
      process.exit(cmd ? 1 : 0);
  }
}

main();
