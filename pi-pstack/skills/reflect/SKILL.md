---
name: reflect
description: Spawn three parallel review subagents over the active transcript, surface learnings, and route each to a concrete edit on an existing skill. Use when the user says reflect.
disable-model-invocation: true
---

# Reflect

Mine the current conversation for durable learnings, then route them into skill edits.

## When to invoke

Invoke when the user says "reflect" or "/reflect". Skip when the conversation is trivial, off-topic, or already covered by an existing skill the parent followed correctly. One-offs are not learnings.

## Process

### 1. Locate the active transcript

The active transcript is `$PI_SESSION_FILE`. Use it directly when present. To choose an earlier transcript for this working directory, use the `recall` tool and read only a path it returns. Never glob Pi's global session directory. If no session file resolves, write a tight digest of the current session and pass that instead.

### 2. Spawn three reviewers in parallel

The three lenses take different models, so `args.tasks` cannot carry them (it rejects any item field beyond `agent` and `task`). Resolve `$PI_SESSION_FILE` **before** the workflow block and store it as a plain string variable. The workflow sandbox does not expose `process.env`, so any reference to it inside a `` ```js workflow `` block throws `ReferenceError: process is not defined`. Pass the resolved path as a literal string in each reviewer's task prompt.

Spawn them with one `workflow: true` script: write a `` ```js workflow `` block calling `runs.all([...])` with three items, each `agent: "poteto-agent"`, its lens `model` from the table below (omit `model` on an item to inherit the parent), and a prompt that forbids file writes. Reviewers may use MCPs available to their Pi child process for context lookups (tickets, chat threads, observability traces referenced in the transcript). The parent applies edits.

```js workflow
const r = await runs.all([
  { key: "judgment", agent: "poteto-agent", model: "<reflect-judgment model>", task: "<judgment-reviewer brief>" },
  { key: "tooling", agent: "poteto-agent", model: "<reflect-tooling model>", task: "<tooling-reviewer brief>" },
  { key: "divergent", agent: "poteto-agent", model: "<reflect-judgment model>", task: "<divergent-reviewer brief>" }
]);
return r.map((x) => x.output);
```

| Lens | `model` | Prompt template |
|---|---|---|
| Judgment | the `reflect-judgment` model from the pstack model map, else omit `model` to inherit the parent | `references/judgment-reviewer.md` |
| Tooling | the `reflect-tooling` model from the pstack model map, else omit `model` to inherit the parent | `references/tooling-reviewer.md` |
| Divergent | the `reflect-judgment` model from the pstack model map, else omit `model` to inherit the parent | `references/divergent-reviewer.md` |

Pass each template verbatim, substituting the transcript path or digest where marked. Reviewers return findings in the `subagent` result.

### 3. Synthesize

One `subagent` call using `agent: "poteto-agent"` (omit `model` to inherit the parent, or pin one with a per-call `model` or `subagents.agentOverrides.<agent>.model`). The synthesizer may use MCPs available to its Pi child process to spot-check citations. Use `references/synthesizer.md` verbatim, with each reviewer's full output inlined where marked. The synthesizer returns a structured Accepted / Rejected / Backlog list.

### 4. Structural enforcement check

Sanity-check the synthesizer's Accepted list. For any item that would be enforced more reliably by a lint rule, script, metadata flag, or runtime check, move it from Accepted to Backlog. See the **encode-lessons-in-structure** principle skill.

### 5. Apply

Before applying any Accepted edit, present the synthesizer's full Accepted/Rejected/Backlog output to the user and wait for explicit approval. The user picks which subset to apply and may redirect routings. Skill changes affect every future agent in the org. Do not auto-apply.

Backlog items file to whatever devex / backlog tracker your team uses automatically. Only the Accepted list waits for approval.

For each approved Accepted item, follow the Routing field exactly:

- Trivial existing-skill edit (a one-line bullet, a tightened sentence, a stale fact corrected): parent does directly.
- Substantive existing-skill edit (a new section, a new pattern table, more than ~10 lines): hand to the Pi Agent Skills standard and run its draft / test / iterate loop.
- `tune description: <skill path>` (the skill exists but didn't trigger when it should have): hand to the Pi Agent Skills standard and run its description-optimization loop.
- `new skill via Pi skill authoring: <kebab-name>`: hand creation to the Pi Agent Skills standard. Do not invent the shape ad hoc.

If your environment ships a SKILL.md validator, run it on every touched skill before declaring done. Skip this step if it doesn't.

### 6. Summarize for the user

Short list, no preamble:

- Edits applied: `<skill path>`. What changed, one line each.
- New skills created: `<skill path>`. One line each (rare).
- Backlog filed to the devex tracker: `<issue title>` (`<tags>`). One line each.
- Dropped: one line per rejected finding + reason from the synthesizer.
