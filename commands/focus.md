---
description: Set or reset the PaceBar goal for this project (the 0→100 north star)
argument-hint: [optional one-line goal]
allowed-tools: Bash(node:*), Bash(~/.pacebar/pace.js:*)
---

The user wants to set (or reset) their **PaceBar** goal for this project. This is the
0→100 north star the bar tracks for the rest of the session.

Run a short, friendly interview — ask these four questions (you may infer obvious
answers from `$ARGUMENTS` or the recent conversation and just confirm them):

1. **What are you building?**
2. **What is the end goal / definition of done?**
3. **Where are you right now?** (the starting point — this sets the initial progress)
4. **What does 100% look like?** (the concrete target)

Then nail the **money thesis**: *how does finishing this actually make money?* Be
honest — if it plausibly can't, tell them so before recording anything. Surfacing
non-revenue work is the entire reason PaceBar exists.

From the answers, draft 3–6 milestones that span 0→100, estimate a starting
`progress` and an honest `moneyFit` (0–100), then record it:

```bash
node ~/.pacebar/pace.js set-goal --json '{
  "title": "<short goal name>",
  "endGoal": "<definition of done>",
  "startingPoint": "<where they are now>",
  "target": "<what 100% looks like>",
  "moneyThesis": "<how this makes money>",
  "moneyFit": <0-100>,
  "progress": <0-100>,
  "milestones": ["…", "…", "…"]
}'
```

Confirm what you recorded and remind them the bar will now track progress, drift,
and money-fit — and that you'll flag detours that don't move toward the goal or toward money.
