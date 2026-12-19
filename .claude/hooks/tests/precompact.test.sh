#!/usr/bin/env bash
# Self-test for .claude/hooks/precompact.sh on a throwaway git repo. Run: bash .claude/hooks/tests/precompact.test.sh
set -u
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
hook="$root/.claude/hooks/precompact.sh"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
fail=0

check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi
}
has() { grep -qF -- "$1" "$tmp/out" && echo 1 || echo 0; }

repo="$tmp/repo"
mkdir -p "$repo/specs" "$repo/docs/plans"
(
  cd "$repo" && git init -q -b feat/x && git config user.email t@t && git config user.name t
  for f in specs/2026-12-01-old.md specs/2026-12-09-mid.md specs/2026-12-16-new.md specs/README.md \
           specs/2026-12-17-new.research.md specs/zz-undated.md docs/plans/2026-12-10-a.md docs/plans/2026-12-16-b.md \
           docs/plans/2026-12-17-b.run.md docs/plans/README.md; do echo x > "$f"; done
  git add -A && git commit -qm "first commit"
  echo y > specs/2026-12-16-new.md
) || { echo "FAIL setup"; exit 1; }

run() { # $1 = project dir, $2 = stdin json; prints exit code
  printf '%s' "$2" | CLAUDE_PROJECT_DIR="$1" bash "$hook" >"$tmp/out" 2>"$tmp/err"
  echo $?
}

check "auto compaction: exit 0" 0 "$(run "$repo" '{"trigger":"auto","custom_instructions":null}')"
check "rules text present" 1 "$(has 'decisions taken and why')"
check "branch printed" 1 "$(has 'branch: feat/x')"
check "dirty file listed" 1 "$(has 'specs/2026-12-16-new.md')"
check "last commit listed" 1 "$(has 'first commit')"
check "newest spec listed" 1 "$(has '  specs/2026-12-09-mid.md')"
check "oldest spec not listed" 0 "$(has 'specs/2026-12-01-old.md')"
check "research file skipped" 0 "$(has 'new.research.md')"
check "undated spec skipped" 0 "$(has 'zz-undated.md')"
check "README skipped" 0 "$(has 'README.md')"
check "newest plan listed" 1 "$(has '  docs/plans/2026-12-16-b.md')"
check "run file skipped" 0 "$(has 'b.run.md')"
check "output under 10000 chars" 1 "$([ "$(wc -c <"$tmp/out")" -lt 10000 ] && echo 1 || echo 0)"
check "nothing on stderr" 0 "$(wc -c <"$tmp/err" | tr -d ' ')"

check "manual /compact: exit 0" 0 "$(run "$repo" '{"trigger":"manual","custom_instructions":"keep SPEC-08"}')"
check "garbage stdin: exit 0" 0 "$(run "$repo" 'not json')"
check "outside git repo: exit 0" 0 "$(run "$tmp" '{}')"
check "outside git repo: rules still printed" 1 "$(has 'decisions taken and why')"
check "missing project dir: exit 0" 0 "$(run "$tmp/nope" '{}')"

: > "$repo/specs/2026-12-30-\$(touch pwned).md"
run "$repo" '{"trigger":"auto"}' >/dev/null
check "odd file name printed as text" 1 "$(has '$(touch pwned)')"
check "file name not executed" 0 "$([ -e "$repo/pwned" ] || [ -e "$repo/specs/pwned" ] && echo 1 || echo 0)"

[ "$fail" = 0 ] && echo "all passed" || { echo "FAILURES"; exit 1; }
