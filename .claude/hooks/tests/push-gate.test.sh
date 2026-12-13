#!/usr/bin/env bash
# Self-test for .claude/hooks/push-gate.sh (fake pnpm on PATH). Run: bash .claude/hooks/tests/push-gate.test.sh
set -u
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
hook="$root/.claude/hooks/push-gate.sh"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
fail=0

mkfake() { # $1 = exit code
  printf '#!/bin/sh\necho "ran" >> "%s/ran"\nif [ "%s" != 0 ]; then echo " FAIL  test/evals-scoring.test.ts > AC-27"; echo "AssertionError: expected 1 to be 2"; echo "SECRET_SHOULD_NOT_APPEAR_$HOME" >/dev/null; fi\nexit %s\n' "$tmp" "$1" "$1" > "$tmp/bin/pnpm"
  chmod +x "$tmp/bin/pnpm"
}
run() { # $1 = command string; prints exit code; stderr to $tmp/err
  rm -f "$tmp/ran"
  jq -n --arg c "$1" '{tool_input:{command:$c}}' | PATH="$tmp/bin:$PATH" CLAUDE_PROJECT_DIR="$root" bash "$hook" 2>"$tmp/err"
  echo $?
}
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi
}

mkfake 0
check "AC-43: push allowed on pass" 0 "$(run 'git push origin main')"
check "AC-43: ran verify on push" 1 "$([ -f "$tmp/ran" ] && echo 1 || echo 0)"
check "AC-43: git -C x push gated" 1 "$(run 'git -C sub push' >/dev/null; [ -f "$tmp/ran" ] && echo 1 || echo 0)"
check "AC-43: chained after && gated" 1 "$(run 'echo hi && git push' >/dev/null; [ -f "$tmp/ran" ] && echo 1 || echo 0)"
check "AC-43: non-push untouched" 0 "$(run 'git status')"
check "AC-43: non-push does not run verify" 0 "$(run 'git status' >/dev/null; [ -f "$tmp/ran" ] && echo 1 || echo 0)"
check "AC-43: 'git pushd'-like word not matched" 0 "$(run 'echo git pushing' >/dev/null; [ -f "$tmp/ran" ] && echo 1 || echo 0)"

mkfake 1
check "AC-43: push denied on failure" 2 "$(run 'git push')"
check "AC-43: stderr has summary" 1 "$(grep -q 'verify:l06 failed' "$tmp/err" && grep -q 'AssertionError' "$tmp/err" && echo 1 || echo 0)"
check "AC-43: non-push allowed even when verify fails" 0 "$(run 'ls')"

mkfake 0
sentinel="$tmp/pwned"
run "git push; touch $sentinel" >/dev/null
check "AC-44: ';' injection not executed" 0 "$([ -e "$sentinel" ] && echo 1 || echo 0)"
run "git push \$(touch $sentinel)" >/dev/null
check "AC-44: \$() injection not executed" 0 "$([ -e "$sentinel" ] && echo 1 || echo 0)"
run "echo \$(touch $sentinel)" >/dev/null
check "AC-44: \$() in non-push not executed" 0 "$([ -e "$sentinel" ] && echo 1 || echo 0)"
mkfake 1
run "git push \$(touch $sentinel)" >/dev/null
check "AC-44: no env in output" 0 "$(grep -c "$HOME" "$tmp/err")"

[ "$fail" = 0 ] && echo "all passed" || { echo "FAILURES"; exit 1; }
