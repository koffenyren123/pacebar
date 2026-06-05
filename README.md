# PaceBar

A tiny **0→100 bar** that lives at the bottom of your Claude Code session — but it
tracks more than progress. PaceBar interviews you about what you're building, turns
that into a plan, then keeps you honest about two things every working session drifts
on:

- **Are you still doing what you set out to do?** (drift detection)
- **Can this actually make money?** (revenue discipline)

If the answer to either turns sour, the bar goes amber/red and Claude says so out loud.

```
PaceBar ▕████████░░░░░░░░░░▏ 42%  ◎ Ship CRM billing  $85%  ✓on-track
```

The fill is your progress. The color is your discipline — it only stays green while
you're on-goal **and** the work plausibly makes money. `$85%` is the money-fit of what
you're doing right now.

## How it works

- **SessionStart hook** — on a new session, once Claude understands what you're working
  on, it offers to set your PaceBar (hybrid kickoff: it suggests, you confirm) and asks
  four questions: *What are you building? End goal? Where are you now? What's the target?*
  — plus the money thesis: *how does finishing this make money?*
- **UserPromptSubmit hook** — every turn, Claude is silently re-anchored to your north
  star, so a request that pulls away from the goal (or away from revenue) gets flagged.
- **Statusline** — renders the bar from a small per-project state file.
- **Claude self-reports** — after meaningful steps, Claude updates progress / money-fit /
  alignment via `pace tick`. No extra API calls, fully private, nothing leaves your machine.

State is stored per project under `~/.pacebar/state/`. Each repo gets its own 0→100.

## Install

```text
/plugin marketplace add christoffernyren/pacebar
/plugin install pacebar@pacebar
/pacebar:setup
```

`/pacebar:setup` installs the runtime into `~/.pacebar` and wires the statusline into
your `~/.claude/settings.json`. **If you already have a custom statusline it will not
overwrite it** — it backs up your settings and lets you replace it or chain both.

Prefer the command line?

```bash
git clone https://github.com/christoffernyren/pacebar
bash pacebar/install.sh --statusline   # add --force only if replacing an existing statusline
```

## Commands

| Command | What it does |
|---|---|
| `/pacebar:focus` | Set or reset the goal (the 0→100 north star) for this project |
| `/pacebar:focus-status` | Full readout — goal, progress, money-fit, milestones, honest reality check |
| `/pacebar:focus-reset` | Clear the goal and start fresh |
| `/pacebar:setup` | Install the runtime + wire the statusline |

## CLI (what Claude calls under the hood)

```bash
node ~/.pacebar/pace.js set-goal --json '{"title":"…","target":"…","moneyThesis":"…","moneyFit":70,"milestones":["…"]}'
node ~/.pacebar/pace.js tick --progress 55 --money 80 --aligned true --note "wired Stripe checkout"
node ~/.pacebar/pace.js status
node ~/.pacebar/pace.js reset
```

## Requirements

- Node.js (any recent version) — used by the statusline, hooks, and CLI. No npm install, no dependencies.
- Claude Code with plugin support.

## Develop / test

```bash
node --test          # run the unit tests
```

## License

MIT
