#!/usr/bin/env bash
# Self-test for .claude/hooks/pr-gate.sh: the gate judges the repo the PR is opened from.
# Two throwaway git repos, each with a fake prsr.mjs that prints its repo name and
# blocks (exit 2) only in the "blocked" repo. Run: bash .claude/hooks/tests/pr-gate.test.sh
set -u
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
hook="$root/.claude/hooks/pr-gate.sh"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
fail=0

mkrepo() { # $1 = name, $2 = exit code of its fake prsr hook
  mkdir -p "$tmp/$1/.claude/skills/pr-self-review/scripts"
  git -C "$tmp/$1" init -q
  printf 'process.stdin.resume(); process.stdin.on("end", () => { console.error("gate:%s"); process.exit(%s); });\n' "$1" "$2" \
    > "$tmp/$1/.claude/skills/pr-self-review/scripts/prsr.mjs"
}
mkrepo project 2   # the session's project dir: blocked
mkrepo other 0     # a sibling worktree: open

run() { # $1 = command, $2 = hook cwd; prints exit code; stderr to $tmp/err
  jq -n --arg c "$1" --arg d "$2" '{tool_input:{command:$c}, cwd:$d}' \
    | CLAUDE_PROJECT_DIR="$tmp/project" bash "$hook" 2>"$tmp/err"
  echo $?
}
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi
}

check "plain gh pr create judged in the project dir" 2 "$(run 'gh pr create --fill' "$tmp/project")"
check "cd <abs other> && gh pr create judged in other" 0 "$(run "cd $tmp/other && gh pr create --fill" "$tmp/project")"
check "stderr names the repo that was judged" 1 "$(grep -q 'gate:other' "$tmp/err" && echo 1 || echo 0)"
check "relative cd resolved against hook cwd" 0 "$(run 'cd ../other && gh pr create' "$tmp/project")"
check "quoted cd path" 0 "$(run "cd \"$tmp/other\" && gh pr create" "$tmp/project")"
check "hook cwd in other, no cd" 0 "$(run 'gh pr create' "$tmp/other")"
check "cd after gh pr create is ignored" 2 "$(run "gh pr create; cd $tmp/other" "$tmp/project")"
check "cd into a non-repo falls back to project" 2 "$(run "cd $tmp && gh pr create" "$tmp/project")"
sentinel="$tmp/pwned"
run "cd \$(touch $sentinel) && gh pr create" "$tmp/project" >/dev/null
check "command text is never executed" 0 "$([ -e "$sentinel" ] && echo 1 || echo 0)"

exit $fail
