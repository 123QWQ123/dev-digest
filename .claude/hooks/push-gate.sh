#!/usr/bin/env bash
# Claude Code PreToolUse hook (matcher: Bash). On `git push` runs the fixed
# `cd server && pnpm verify:l06` and blocks (exit 2) when it fails.
# The command text is only matched against a regex; it is never eval'd, sourced or interpolated.
# Output on failure: only vitest FAIL/assertion lines (no env dump, no set -x).
set -u
cmd="$(jq -r '.tool_input.command // ""' 2>/dev/null)" || exit 0
re='(^|[;&|(]|&&|\|\|)[[:space:]]*git([[:space:]]+(-C[[:space:]]+[^[:space:]]+|-c[[:space:]]+[^[:space:]]+|--[a-z-]+(=[^[:space:]]*)?))*[[:space:]]+push([[:space:]]|$)'
[[ "$cmd" =~ $re ]] || exit 0

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"
[ -n "$root" ] && [ -d "$root/server" ] || exit 0
log="$(mktemp "${TMPDIR:-/tmp}/push-gate.XXXXXX")" || exit 0
trap 'rm -f "$log"' EXIT

if (cd "$root/server" && pnpm verify:l06) >"$log" 2>&1; then
  exit 0
fi
{
  echo "verify:l06 failed - push blocked. Fix the failing tests, then push again."
  grep -E 'FAIL|✗|×|AssertionError|expected' "$log" | tail -n 30
} >&2
exit 2
