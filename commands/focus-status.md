---
description: Show the full PaceBar readout for this project — goal, progress, money-fit, milestones
allowed-tools: Bash(node:*), Bash(~/.pacebar/pace.js:*)
---

Show the user their current **PaceBar** state. Run:

```bash
node ~/.pacebar/pace.js status
```

Then give an honest one-paragraph reality check:

- Is the **progress** number believable given what's actually been done?
- Is the current work **on-goal**, or has it drifted from the stated target?
- Is this a **money-making activity**? If the money-fit is low, say plainly that they
  may be working on the wrong thing.

If anything has changed since the last update, refresh the bar with
`node ~/.pacebar/pace.js tick …`.
