'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');

// Isolate state under a temp HOME so tests never touch the real ~/.pacebar.
const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'pacebar-test-'));
process.env.HOME = TMP_HOME;
process.env.USERPROFILE = TMP_HOME;
delete process.env.CLAUDE_PROJECT_DIR;

// Require AFTER overriding HOME so PACE_HOME resolves under the temp dir.
const core = require('../scripts/lib/core');
const PROJECT = path.join(TMP_HOME, 'proj');
fs.mkdirSync(PROJECT, { recursive: true });

function strip(s) {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

test('clamp bounds values to 0..100 and rounds', () => {
  assert.equal(core.clamp(-5), 0);
  assert.equal(core.clamp(150), 100);
  assert.equal(core.clamp(42.6), 43);
  assert.equal(core.clamp('not a number'), 0);
});

test('render shows the empty-state prompt when no goal', () => {
  const out = strip(core.render(null));
  assert.match(out, /no goal/);
  assert.match(out, /\/pacebar:focus/);
});

test('saveState then loadState round-trips and keys per project', () => {
  const saved = core.saveState(PROJECT, {
    goal: { title: 'Ship billing', target: 'Charge first customer', milestones: [] },
    progress: 30,
    moneyFit: 80,
    aligned: true,
  });
  assert.equal(saved.project, path.resolve(PROJECT));
  assert.ok(saved.updatedAt, 'stamps updatedAt');

  const loaded = core.loadState(PROJECT);
  assert.equal(loaded.goal.title, 'Ship billing');
  assert.equal(loaded.progress, 30);

  const other = path.join(TMP_HOME, 'other');
  fs.mkdirSync(other, { recursive: true });
  assert.equal(core.loadState(other), null, 'a different project has independent state');
});

test('render encodes progress and money-fit', () => {
  const out = strip(
    core.render({ goal: { title: 'X' }, progress: 50, moneyFit: 85, aligned: true })
  );
  assert.match(out, /50%/);
  assert.match(out, /\$85%/);
  assert.match(out, /on-track/);
});

test('render flags drift', () => {
  const out = strip(
    core.render({ goal: { title: 'X' }, progress: 90, moneyFit: 20, aligned: false })
  );
  assert.match(out, /drift/);
});

test('promptAnchor names the north star and the money discipline', () => {
  const anchor = core.promptAnchor({
    goal: { title: 'Ship billing', target: 'first paid customer' },
    progress: 40,
    moneyFit: 75,
    aligned: true,
  });
  assert.match(anchor, /North star: Ship billing/);
  assert.match(anchor, /money/i);
});

test('clearState removes the project file', () => {
  assert.ok(core.loadState(PROJECT), 'state exists before clear');
  core.clearState(PROJECT);
  assert.equal(core.loadState(PROJECT), null, 'state gone after clear');
});
