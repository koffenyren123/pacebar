'use strict';

/**
 * PaceBar core — state + rendering + context builders.
 * Pure Node, zero dependencies. Shared by the statusline, the CLI, and the hooks.
 *
 * State lives at ~/.pacebar/state/<project-key>.json so that BOTH the statusline
 * (configured from the user's settings.json, no plugin env vars) and the hooks /
 * CLI (run inside the plugin) resolve to the same file for a given project.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const HOME = os.homedir();
const PACE_HOME = path.join(HOME, '.pacebar');
const STATE_DIR = path.join(PACE_HOME, 'state');

const STATE_VERSION = 1;
const BAR_WIDTH = 18;
const HISTORY_CAP = 50;
const MONEY_OK = 65; // green at/above
const MONEY_WARN = 40; // yellow at/above, red below

// ---------------------------------------------------------------------------
// Project resolution + paths
// ---------------------------------------------------------------------------

/**
 * Resolve the project root used as the state key. Order of trust:
 *   1. an explicit hint that exists on disk (statusline passes workspace.project_dir)
 *   2. CLAUDE_PROJECT_DIR (set by Claude Code for hooks and session Bash calls)
 *   3. the git top-level of the current directory
 *   4. the current working directory
 * Steps 1-2 keep the statusline and the hooks in agreement without a git call
 * in the hot path; git is only a fallback.
 */
function resolveProjectRoot(hint) {
  const candidates = [hint, process.env.CLAUDE_PROJECT_DIR];
  for (const dir of candidates) {
    if (dir && existsDir(dir)) return path.resolve(dir);
  }
  const gitRoot = gitToplevel(process.cwd());
  if (gitRoot) return gitRoot;
  return process.cwd();
}

function existsDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch (_) {
    return false;
  }
}

function gitToplevel(fromDir) {
  try {
    const out = execFileSync('git', ['-C', fromDir, 'rev-parse', '--show-toplevel'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const root = out.toString().trim();
    return root || null;
  } catch (_) {
    return null;
  }
}

function projectKey(root) {
  return crypto.createHash('sha1').update(path.resolve(root)).digest('hex').slice(0, 16);
}

function statePath(root) {
  return path.join(STATE_DIR, `${projectKey(root)}.json`);
}

// ---------------------------------------------------------------------------
// State load / save
// ---------------------------------------------------------------------------

function loadState(root) {
  try {
    return JSON.parse(fs.readFileSync(statePath(root), 'utf8'));
  } catch (_) {
    return null;
  }
}

function saveState(root, state) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const next = {
    version: STATE_VERSION,
    ...state,
    project: path.resolve(root),
    updatedAt: nowIso(),
  };
  fs.writeFileSync(statePath(root), `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

function clearState(root) {
  try {
    fs.unlinkSync(statePath(root));
    return true;
  } catch (_) {
    return false;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function clamp(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, Math.round(v)));
}

// ---------------------------------------------------------------------------
// Rendering (ANSI) — the statusline bar
// ---------------------------------------------------------------------------

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};

function moneyColor(fit) {
  if (fit >= MONEY_OK) return C.green;
  if (fit >= MONEY_WARN) return C.yellow;
  return C.red;
}

function fillColor(state) {
  // The fill encodes discipline, not just completion: off-goal or low money-fit
  // turns it red/amber even when progress is high. That is the whole point.
  if (!state.aligned || state.moneyFit < MONEY_WARN) return C.red;
  if (state.moneyFit < MONEY_OK) return C.yellow;
  return C.green;
}

function truncate(str, max) {
  const s = String(str || '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Render the one-line statusline for a project's state (ANSI colored). */
function render(state) {
  if (!state || !state.goal) {
    return `${C.gray}PaceBar ○ no goal — run ${C.reset}${C.cyan}/pacebar:focus${C.reset}${C.gray} to set your 0→100${C.reset}`;
  }
  const progress = clamp(state.progress);
  const money = clamp(state.moneyFit);
  const filled = Math.round((progress / 100) * BAR_WIDTH);
  const bar = `${fillColor(state)}${'█'.repeat(filled)}${C.gray}${'░'.repeat(BAR_WIDTH - filled)}${C.reset}`;
  const title = truncate(state.goal.title || 'goal', 28);
  const flag = state.aligned
    ? `${C.green}✓on-track${C.reset}`
    : `${C.red}⚠ drift${C.reset}`;
  return (
    `${C.bold}PaceBar${C.reset} ▕${bar}▏ ${C.bold}${progress}%${C.reset}` +
    `  ${C.dim}◎${C.reset} ${title}` +
    `  ${moneyColor(money)}$${money}%${C.reset}  ${flag}`
  );
}

// ---------------------------------------------------------------------------
// Human-readable status (CLI output + /pacebar:focus-status)
// ---------------------------------------------------------------------------

function statusText(state) {
  if (!state || !state.goal) {
    return 'PaceBar: no goal set for this project. Set one with `/pacebar:focus`.';
  }
  const g = state.goal;
  const lines = [
    `🎯 PaceBar — ${g.title}`,
    `   Progress : ${bar20(state.progress)} ${clamp(state.progress)}%`,
    `   Money-fit: ${clamp(state.moneyFit)}%   Status: ${state.aligned ? 'on-track' : 'DRIFT ⚠'}`,
  ];
  if (g.target) lines.push(`   Target   : ${g.target}`);
  if (g.moneyThesis) lines.push(`   Money    : ${g.moneyThesis}`);
  if (g.milestones && g.milestones.length) {
    lines.push('   Milestones:');
    for (const m of g.milestones) lines.push(`     ${m.done ? '☑' : '☐'} ${m.label}`);
  }
  if (state.lastNote) lines.push(`   Last     : ${state.lastNote}`);
  return lines.join('\n');
}

function bar20(progress) {
  const filled = Math.round((clamp(progress) / 100) * 20);
  return `[${'█'.repeat(filled)}${'░'.repeat(20 - filled)}]`;
}

// ---------------------------------------------------------------------------
// Context injected into the chat (hooks)
// ---------------------------------------------------------------------------

const PACE_CLI = path.join(PACE_HOME, 'pace.js');

function sessionContextEmpty() {
  return [
    '🎯 PaceBar is installed for this project but no goal is set yet.',
    "Don't interrupt the user up front. Once you genuinely understand what they're",
    'working on, OFFER to set their PaceBar (they chose hybrid kickoff — suggest, let',
    'them confirm; never force it). When they accept, ask these four quick questions:',
    '  1. What are you building?',
    '  2. What is the end goal / definition of done?',
    '  3. Where are you right now (the starting point)?',
    '  4. What does 100% look like — the concrete target?',
    'Then establish the MONEY THESIS: how does finishing this actually make money? If it',
    "plausibly can't, say so honestly — surfacing that is the entire point of PaceBar.",
    'Record it with:',
    `  node ${PACE_CLI} set-goal --json '{"title":"…","endGoal":"…","startingPoint":"…","target":"…","moneyThesis":"…","moneyFit":70,"milestones":["…","…"]}'`,
    'After that, keep the bar honest: following each meaningful step run',
    `  node ${PACE_CLI} tick --progress <0-100> --money <0-100> --aligned true|false --note "what you did"`,
    'and name any drift or non-revenue detour out loud.',
  ].join('\n');
}

function sessionContextActive(state) {
  const g = state.goal;
  return [
    `🎯 PaceBar active — goal: ${g.title}`,
    `Progress ${clamp(state.progress)}% · money-fit ${clamp(state.moneyFit)}% · status ${state.aligned ? 'on-track' : 'DRIFT ⚠'}`,
    g.target ? `Target: ${g.target}` : '',
    g.moneyThesis ? `Money thesis: ${g.moneyThesis}` : '',
    'Keep the bar current — after each meaningful step run:',
    `  node ${PACE_CLI} tick --progress <0-100> --money <0-100> --aligned true|false --note "…"`,
    'If the user veers off-goal or into work that will not make money, name it and steer',
    `back. Recall the full plan anytime with: node ${PACE_CLI} status`,
  ]
    .filter(Boolean)
    .join('\n');
}

function promptAnchor(state) {
  const g = state.goal;
  return (
    `[PaceBar] North star: ${truncate(g.title, 40)}${g.target ? ` (→ ${truncate(g.target, 40)})` : ''}. ` +
    `Progress ${clamp(state.progress)}% · money-fit ${clamp(state.moneyFit)}% · ${state.aligned ? 'on-track' : 'DRIFT ⚠'}. ` +
    'If this request advances the goal and can make money, proceed. If it is a drift or a ' +
    'non-revenue detour, flag it briefly before doing it. Update the bar with `pace tick` after meaningful steps.'
  );
}

module.exports = {
  PACE_HOME,
  STATE_DIR,
  PACE_CLI,
  STATE_VERSION,
  resolveProjectRoot,
  gitToplevel,
  projectKey,
  statePath,
  loadState,
  saveState,
  clearState,
  clamp,
  render,
  statusText,
  sessionContextEmpty,
  sessionContextActive,
  promptAnchor,
};
