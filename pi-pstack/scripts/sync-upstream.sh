#!/usr/bin/env bash
set -euo pipefail

# Sync portable skills from backnotprop/pstack into pi-pstack/skills/.
# Usage:
#   ./pi-pstack/scripts/sync-upstream.sh [local-backnotprop-pstack-path]
#
# If no local path is provided, shallow-clones https://github.com/backnotprop/pstack.git
# into a temporary directory.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TARGET_SKILLS="$PKG_ROOT/skills"

TMP_CLONE=""
cleanup() {
  if [[ -n "$TMP_CLONE" && -d "$TMP_CLONE" ]]; then
    rm -rf "$TMP_CLONE"
  fi
}
trap cleanup EXIT

if [[ $# -ge 1 ]]; then
  UPSTREAM_DIR="$1"
else
  TMP_CLONE="$(mktemp -d)"
  echo "Cloning backnotprop/pstack..."
  git clone --depth 1 https://github.com/backnotprop/pstack.git "$TMP_CLONE"
  UPSTREAM_DIR="$TMP_CLONE"
fi

if [[ ! -d "$UPSTREAM_DIR/skills" ]]; then
  echo "error: $UPSTREAM_DIR/skills not found" >&2
  exit 1
fi

UPSTREAM_SHA="$(git -C "$UPSTREAM_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)"
echo "Syncing skills from $UPSTREAM_DIR ($UPSTREAM_SHA) -> $TARGET_SKILLS"

# Sync all portable skills:
# - Exclude Cursor-only make-bot-ui
# - Exclude Codex-only agents/openai.yaml policy files
rsync -a --delete \
  --exclude='make-bot-ui/' \
  --exclude='make-bot-ui' \
  --exclude='*/agents/openai.yaml' \
  --exclude='*/agents/' \
  "$UPSTREAM_DIR/skills/" "$TARGET_SKILLS/"

SKILL_COUNT="$(find "$TARGET_SKILLS" -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ')"
echo "Synced $SKILL_COUNT portable skills from backnotprop/pstack @ $UPSTREAM_SHA."
echo
echo "Pi-patched skills to review / re-apply if overwritten:"
echo "  - skills/poteto-mode/SKILL.md (+ playbooks/opening-a-pr.md)"
echo "  - skills/setup-pstack/SKILL.md"
echo "  - skills/arena/SKILL.md"
echo "  - skills/swarm/SKILL.md"
echo "  - skills/interrogate/SKILL.md"
echo "  - skills/how/SKILL.md"
echo "  - skills/no-comments/SKILL.md"
echo "  - skills/poteto-help/SKILL.md (Pi install, models.json, subagent wiring, links)"
echo "  - skills/poteto-mode/scripts/watch-pr/{policy,types}.ts (owner-gate rollup fix)"
echo "  - skills/statechart/scripts/{run.ts,test/cli.test.ts} (typecheck fixes)"
echo "  - skills/principle-prove-it-works/SKILL.md (local /reflect rule)"
