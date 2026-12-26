#!/usr/bin/env bash
# Claude Code PreCompact hook (manual /compact and auto-compaction).
# Its stdout (exit 0) becomes extra instructions for the compaction summary, so a bare
# `/compact` keeps what matters without typing a focus. It never blocks compaction (always exit 0).
# Output: fixed keep/drop rules + current branch, dirty files, last commits and the newest
# specs/plans (by the YYYY-MM-DD name prefix), so the summary can point at files instead of copying them.
# Reads nothing from the hook input; file names are only printed, never eval'd. Capped well under 10 000 chars.
# Self-test: bash .claude/hooks/tests/precompact.test.sh
set -u
cat >/dev/null 2>&1 || true

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"

cat <<'EOF'
DevDigest compaction rules. Keep in the summary:
- decisions taken and why (incl. the user's answers to questions), with spec AC-IDs / plan task IDs;
- the user's corrections and rules stated in this session (verbatim if short);
- open questions and decisions still pending from the user;
- what was changed (file paths + one line why), what is committed vs not, failing checks and their cause;
- the exact next step.
Drop: file contents, long tool / test output, resolved dead ends (one line each at most).
Prefer paths to the spec / plan files below over copying their text.
EOF

[ -n "$root" ] && [ -d "$root" ] || exit 0
cd "$root" 2>/dev/null || exit 0

# Newest files in a dir by date-prefixed name (undated ones skipped), skipping companion files.
newest() { # $1 = dir
  [ -d "$1" ] || return 0
  find "$1" -maxdepth 1 -type f -name '[0-9]*.md' \
    ! -name 'README.md' ! -name '*.research.md' ! -name '*.run.md' ! -name '*.cross-review.md' 2>/dev/null \
    | LC_ALL=C sort | tail -n 2 | sed 's/^\.\///; s/^/  /'
}

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo
  echo "State at compaction:"
  echo "- branch: $(git branch --show-current 2>/dev/null | head -c 200)"
  dirty="$(git status --short 2>/dev/null | head -n 20 | cut -c1-200)"
  if [ -n "$dirty" ]; then
    echo "- uncommitted (first 20):"
    printf '%s\n' "$dirty" | sed 's/^/  /'
  else
    echo "- working tree clean"
  fi
  echo "- last commits:"
  git log --oneline -3 2>/dev/null | cut -c1-200 | sed 's/^/  /'
fi

specs="$(newest specs)"
plans="$(newest docs/plans)"
[ -n "$specs" ] && { echo "- newest specs:"; printf '%s\n' "$specs" | cut -c1-200; }
[ -n "$plans" ] && { echo "- newest plans:"; printf '%s\n' "$plans" | cut -c1-200; }
exit 0
