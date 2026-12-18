### Opening a PR

Invoked at the end of every other playbook.

Work from a git worktree off trunk, and keep unrelated work out of it. Rebase into small, landable commits. Clean AI slop from the diff (**unslop**) and run **no-comments** before commit.

Title: `type(scope): subject`, naming a real symbol when one carries the change. Body: a one-minute briefing under 40 lines with these `##` headings in order, dropping empty ones: `## Why`, `## What changed`, `## Scope`, `## Tradeoffs` (only rejected alternatives a reviewer would otherwise ask about), `## Blast Radius`, `## Verification`.

Stack follow-ups by base branch. Open PRs ready, through the run's PR tool with `draft: false`. Without one, use `gh pr create` without `--draft`, or `origin pr create --status open` when Origin's CLI resolves the repository. Opening a PR does not start a babysit.

**Stacked delivery.** After merging a stack, later commits on a child branch do not reach trunk automatically. Before declaring a policy or artifact delivered, run `git fetch` and verify the target branch contains the expected content. A successful `gh pr merge` confirms the PR merged; it does not prove a subsequent commit on that branch reached trunk. Route any commit made after a PR merges through a fresh PR targeting the correct base.
