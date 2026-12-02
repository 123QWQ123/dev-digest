#!/usr/bin/env bash
# PreToolUse guard for the planner / implementer subagents (wired in their frontmatter `hooks:`,
# so it applies ONLY inside those subagents — the main session is not affected).
# Usage: agent-guard.sh planner|implementer   (hook JSON on stdin)
# Exit 2 = block; stderr is shown to the subagent.
set -u
role="${1:-}"
input="$(cat)"
tool="$(jq -r '.tool_name // ""' <<<"$input")"
root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"

block() { echo "agent-guard($role): blocked — $1. This is outside your role; report it to the main session instead." >&2; exit 2; }

# Start of a command segment: line start or after ; & | ( ` $( or env assignments.
S='(^|[;&|(`]|\$\()[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'

if [[ "$tool" == "Bash" ]]; then
  cmd="$(jq -r '.tool_input.command // ""' <<<"$input")"
  m() { grep -Eq -- "$1" <<<"$cmd"; }

  # Both roles
  m "${S}git[[:space:]]+(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?(commit|push|reset|checkout|switch|stash|rebase|merge|tag|cherry-pick|revert|clean|restore|am|apply)\b" && block "git write operation"
  m "${S}gh\b"                && block "GitHub CLI"
  m "${S}(docker|docker-compose|psql|pg_dump|pg_restore)\b" && block "Docker / direct DB access"
  m "PR_SELF_REVIEW_SKIP"     && block "PR self-review bypass"
  m "arch:baseline"           && block "arch:baseline (hides violations)"
  m "db:(migrate|seed|push)"  && block "DB migration / seed"
  m "${S}(pnpm|npm|yarn|npx|pnpx)[[:space:]]+(add|install|i|ci|remove|rm|uninstall|un|update|up|upgrade|link|dlx|exec)\b" && block "dependency install/change or arbitrary package exec"
  m "${S}(sudo|curl|wget)\b"  && block "network / privileged command"

  if [[ "$role" == "planner" ]]; then
    # Planner is read-only in the shell: no package scripts, no file mutation.
    m "${S}(pnpm|npm|yarn|node|tsx|npx|pnpx|make)\b" && block "running builds/tests/scripts (planner is read-only)"
    m "${S}(rm|mv|cp|mkdir|touch|tee|chmod|ln|truncate|dd|patch)\b" && block "file mutation in shell"
    m "(sed|perl)[[:space:]]+(-[a-zA-Z]*i|--in-place)" && block "in-place edit"
    m "\-\-fix\b"               && block "--fix scripts"
    m "[^<>&0-9]>[[:space:]]*[^&[:space:]]|^>" && ! m ">[[:space:]]*/dev/null" && block "output redirection to a file"
  fi
  exit 0
fi

if [[ "$tool" == "Write" || "$tool" == "Edit" || "$tool" == "NotebookEdit" || "$tool" == "MultiEdit" ]]; then
  path="$(jq -r '.tool_input.file_path // .tool_input.notebook_path // ""' <<<"$input")"
  [[ "$path" != /* ]] && path="$root/$path"
  # Normalise ../ segments without requiring the file to exist.
  path="$(python3 -c 'import os,sys;print(os.path.normpath(sys.argv[1]))' "$path" 2>/dev/null || echo "$path")"
  rel="${path#"$root"/}"
  [[ "$rel" == "$path" ]] && block "write outside the repository ($path)"

  if [[ "$role" == "planner" ]]; then
    [[ "$tool" != "Write" ]] && block "planner may only Write the plan file"
    [[ "$rel" =~ ^docs/plans/[A-Za-z0-9._-]+\.md$ ]] || block "planner may write only docs/plans/<name>.md (got $rel)"
    exit 0
  fi

  if [[ "$role" == "implementer" ]]; then
    case "$rel" in
      .claude/*|CLAUDE.md|*/CLAUDE.md|.github/*|.git/*) block "editing agent/CI/repo config ($rel)";;
      */pnpm-lock.yaml|*/package-lock.json|pnpm-lock.yaml|package-lock.json) block "editing lockfile ($rel)";;
      client/src/vendor/shared/*) block "client shared copy is generated — edit server/src/vendor/shared and run ./scripts/check-shared.sh --fix";;
      .env|*/.env|.env.*|*/.env.*) block "editing env/secrets file ($rel)";;
    esac
    exit 0
  fi
fi

exit 0
