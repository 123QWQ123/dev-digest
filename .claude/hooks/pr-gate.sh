#!/usr/bin/env bash
# Claude Code PreToolUse hook (matcher: Bash). Blocks `gh pr create` unless the
# pr-self-review verdict is PASS for the branch content. `git push` is not gated.
# Exit 2 = block (stderr goes to Claude). Logic lives in prsr.mjs `hook`.
#
# The gate checks the repo the PR is opened FROM, not always $CLAUDE_PROJECT_DIR: a
# command like `cd ../other-worktree && gh pr create` is judged by that worktree's
# branch and verdict. The directory is read from the command text (last `cd <dir>`
# before `gh pr create`, else the hook input's cwd) and is never executed.
input="$(cat)"
project="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"

dir="$(printf '%s' "$input" | node -e '
  const path = require("path"), os = require("os");
  let j; try { j = JSON.parse(require("fs").readFileSync(0, "utf8")); } catch { process.exit(0); }
  const cmd = String(j?.tool_input?.command ?? "");
  let base = j?.cwd || process.argv[1] || process.cwd();
  const at = cmd.search(/\bgh\s+pr\s+create\b/);
  if (at < 0) process.exit(0);
  const re = /(?:^|&&|;|\|\||\n)\s*cd\s+("[^"]*"|\x27[^\x27]*\x27|[^\s;&|]+)/g;
  let m, dir = null;
  while ((m = re.exec(cmd)) && m.index < at) {
    let d = m[1].replace(/^["\x27]|["\x27]$/g, "");
    if (d === "~" || d.startsWith("~/")) d = os.homedir() + d.slice(1);
    base = path.resolve(base, d); dir = base;
  }
  process.stdout.write(dir ?? base);
' "$project" 2>/dev/null)"

target="$project"
if [ -n "$dir" ] && top="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)"; then
  target="$top"
fi
cd "$target" || exit 0

script="$target/.claude/skills/pr-self-review/scripts/prsr.mjs"
[ -f "$script" ] || script="$project/.claude/skills/pr-self-review/scripts/prsr.mjs"
printf '%s' "$input" | exec node "$script" hook
