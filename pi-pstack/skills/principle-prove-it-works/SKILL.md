---
name: principle-prove-it-works
description: "Apply after completing a task, before declaring done. Verify against the real artifact (run the feature, read the actual value, inspect the diff), not a proxy, self-report, or 'it compiles.'"
disable-model-invocation: true
---

# Prove It Works

Verify every output by checking the real thing directly: run the feature, read the actual value, inspect the diff. Proxies (file mtimes, self-reports, cached output, "it compiles") do not count. When a check fails, suspect the observation method before the system.

## Scope claims to exercised behavior

Rejection tests prove a guard fires. They do not prove the guarded path works. When a feature depends on a positive outcome (a request succeeds, a model is dispatched, a value is returned), require a reachable positive control that exercises the full path. A test suite that only asserts errors and rejections leaves the success path unverified.

Script the check when you can. A deterministic script that reruns the comparison beats a one-time look. Keep its output where the human can see it, and commit it only when the trail must be auditable later.
