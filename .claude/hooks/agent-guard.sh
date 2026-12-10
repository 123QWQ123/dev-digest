#!/usr/bin/env bash
# PreToolUse guard for the project subagents (wired in each agent's frontmatter `hooks:`,
# so it applies ONLY inside those subagents — the main session is not affected).
# Usage: agent-guard.sh <role>   (hook JSON on stdin)
#   role: spec-creator | implementation-planner | implementer | test-writer | architecture-reviewer | plan-verifier | doc-writer
#         | brainstorm | insight-curator
#   An unknown or empty role is blocked (fail-closed).
# Exit 2 = block; stderr is shown to the subagent.
# Self-test: .claude/hooks/tests/agent-guard.test.sh
set -u
role="${1:-}"
input="$(cat)"
tool="$(jq -r '.tool_name // ""' <<<"$input")"
root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"

block() { echo "agent-guard($role): blocked — $1. This is outside your role; report it to the main session instead." >&2; exit 2; }

case "$role" in
  spec-creator|implementation-planner|implementer|test-writer|architecture-reviewer|plan-verifier|doc-writer|brainstorm|insight-curator) ;;
  *) block "unknown agent role '${role}' (fail-closed)";;
esac

# Start of a command segment: line start or after ; & | ( ` $( or env assignments.
S='(^|[;&|(`]|\$\()[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'

# Read-only shell for reviewer-style roles: every command segment must start with an
# allowlisted command, no substitutions, no redirection to files. $1 = extra full-segment
# regex (ERE) that is allowed as is (package scripts for this role).
ro_shell() {
  local extra="$1" stripped split seg first ok w
  # Single quotes stop expansion, so a backtick or $( inside '...' is plain text.
  grep -Eq '\$\(|`|<\(|>\(' <<<"$(sed -E "s/'[^']*'/Q/g" <<<"$cmd")" && block "command substitution in a read-only shell"
  # Ignore quoted text for structure checks (e.g. a '|' or '>' inside a grep pattern).
  stripped="$(sed -E "s/'[^']*'/Q/g; s/\"[^\"]*\"/Q/g" <<<"$cmd")"
  stripped="$(sed -E 's/[0-9]?>[[:space:]]*\/dev\/null//g; s/2>&1//g' <<<"$stripped")"
  grep -q '>' <<<"$stripped" && block "output redirection in a read-only shell"
  split="${stripped//&&/$'\n'}"; split="${split//||/$'\n'}"
  split="${split//;/$'\n'}";     split="${split//|/$'\n'}"; split="${split//&/$'\n'}"
  while IFS= read -r seg; do
    seg="$(sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//' <<<"$seg")"
    [[ -z "$seg" ]] && continue
    if [[ -n "$extra" ]] && grep -Eq -- "$extra" <<<"$seg"; then
      grep -Eq -- '(^|[[:space:]])(--fix|-u|--update|--watch|-w)([[:space:]=]|$)' <<<"$seg" \
        && block "mutating flag in '$seg'"
      continue
    fi
    first="${seg%%[[:space:]]*}"
    ok=0
    for w in ls cat head tail wc grep rg find jq sort uniq cut tr diff date pwd echo test basename dirname realpath cd sed git; do
      [[ "$first" == "$w" ]] && ok=1 && break
    done
    [[ $ok == 1 ]] || block "'$first' is not in the read-only command allowlist"
    case "$first" in
      sed)  m '(^|[[:space:]])(-[a-zA-Z]*i|--in-place)' && block "sed in-place edit"
            m "(^|[;/}'\"[:space:]])[wWe]([[:space:]]|$)" && block "sed write/exec command";;
      find) grep -Eq -- '-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)\b' <<<"$seg" && block "find with an action";;
      rg)   grep -Eq -- '--pre\b' <<<"$seg" && block "rg --pre";;
      sort) grep -Eq -- '(^|[[:space:]])(-o|--output)' <<<"$seg" && block "sort writing a file";;
      uniq) [[ $(wc -w <<<"$(sed -E 's/^uniq//; s/(^|[[:space:]])-[^[:space:]]*//g' <<<"$seg")") -le 1 ]] || block "uniq with an output file";;
      git)  local sub
            sub="$(sed -E 's/^git[[:space:]]+//; s/^(--no-pager[[:space:]]+)?(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?//; s/[[:space:]].*$//' <<<"$seg")"
            [[ "$sub" =~ ^(log|show|diff|blame|grep|status|ls-files|merge-base|rev-parse)$ ]] || block "git '$sub' is not read-only-allowlisted"
            grep -Eq -- '(^|[[:space:]])(-c|-O|--open-files-in-pager|--output(=|[[:space:]]|$)|--ext-diff)' <<<"$seg" && block "git option that writes or runs external programs";;
    esac
  done <<<"$split"
}

if [[ "$tool" == "Bash" ]]; then
  cmd="$(jq -r '.tool_input.command // ""' <<<"$input")"
  m() { grep -Eq -- "$1" <<<"$cmd"; }

  # All roles
  m "${S}git[[:space:]]+(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?(commit|push|reset|checkout|switch|stash|rebase|merge|tag|cherry-pick|revert|clean|restore|am|apply)([[:space:]]|$)" && block "git write operation"
  m "${S}gh\b"                && block "GitHub CLI"
  m "${S}(docker|docker-compose|psql|pg_dump|pg_restore)\b" && block "Docker / direct DB access"
  m "PR_SELF_REVIEW_SKIP"     && block "PR self-review bypass"
  m "arch:baseline"           && block "arch:baseline (hides violations)"
  m "db:(migrate|seed|push)"  && block "DB migration / seed"
  m "${S}(pnpm|npm|yarn|npx|pnpx)[[:space:]]+(add|install|i|ci|remove|rm|uninstall|un|update|up|upgrade|link|dlx|exec)\b" && block "dependency install/change or arbitrary package exec"
  m "${S}(sudo|curl|wget)\b"  && block "network / privileged command"

  # Shared building blocks (ERE, whole segment).
  ARCH='^pnpm (run )?arch:check$|^pnpm depcruise src --config \.dependency-cruiser\.cjs (--ignore-known )?--output-type (err|json)$|^(\./|\.\./)?scripts/check-shared\.sh$'
  CHECKS='^(pnpm|npm) (run )?(typecheck|test|lint)( .*)?$|^npm test( .*)?$|^pnpm vitest run( .*)?$'
  # Compact package checks (scripts/agent-check.sh); `full` runs integration tests too.
  AGENTCHECK='^(\./)?scripts/agent-check\.sh (server|client|reviewer-core|mcp-server|shared)( .*)?$'
  AGENTCHECK_ARCH='^(\./)?scripts/agent-check\.sh (server|client) arch$|^(\./)?scripts/agent-check\.sh shared$'

  case "$role" in
    spec-creator|implementation-planner)
      # Read-only in the shell: no package scripts, no file mutation.
      m "${S}(pnpm|npm|yarn|node|tsx|npx|pnpx|make)\b" && block "running builds/tests/scripts ($role is read-only in the shell)"
      m "agent-check\.sh" && block "running package checks ($role does not run tests)"
      m "${S}(rm|mv|cp|mkdir|touch|tee|chmod|ln|truncate|dd|patch)\b" && block "file mutation in shell"
      m "(sed|perl)[[:space:]]+(-[a-zA-Z]*i|--in-place)" && block "in-place edit"
      m "\-\-fix\b"               && block "--fix scripts"
      m "[^<>&0-9]>[[:space:]]*[^&[:space:]]|^>" && ! m ">[[:space:]]*/dev/null" && block "output redirection to a file"
      ;;
    test-writer)
      # Writes go through Write/Edit (path-checked below); the shell only runs tests and reads.
      m "${S}(rm|mv|cp|mkdir|touch|tee|chmod|ln|truncate|dd|patch)\b" && block "file mutation in shell"
      m "(sed|perl)[[:space:]]+(-[a-zA-Z]*i|--in-place)" && block "in-place edit"
      m "${S}(node|tsx|npx|pnpx|make|perl|python[0-9.]*|ruby|awk)\b" && block "running arbitrary scripts"
      m "${S}(pnpm|npm|yarn)[[:space:]]+(run[[:space:]]+)?(build|dev|start)\b" && block "build / dev server"
      m "(^|[[:space:]])(--fix|-u|--update|--watch)([[:space:]=]|$)" && block "mutating or watch flag (--fix, -u, --update, --watch)"
      m "[^<>&0-9]>[[:space:]]*[^&[:space:]]|^>" && ! m ">[[:space:]]*/dev/null" && block "output redirection to a file"
      ;;
    architecture-reviewer) ro_shell "$ARCH|$AGENTCHECK_ARCH" ;;
    plan-verifier)         ro_shell "$ARCH|$CHECKS|$AGENTCHECK|^bash -n [^[:space:]]+$|^bash \.claude/hooks/tests/agent-guard\.test\.sh$" ;;
    doc-writer|brainstorm|insight-curator) ro_shell "" ;;
  esac
  exit 0
fi

if [[ "$tool" == "Agent" || "$tool" == "Task" ]]; then
  # Only the SDD roles that hand work on may delegate, and only to researcher.
  sub="$(jq -r '.tool_input.subagent_type // ""' <<<"$input")"
  case "$role" in
    spec-creator|implementation-planner)
      [[ "$sub" == "researcher" ]] || block "$role may delegate only to researcher (got '${sub}')";;
    *) block "$role may not spawn subagents";;
  esac
  exit 0
fi

if [[ "$tool" == "Write" || "$tool" == "Edit" || "$tool" == "NotebookEdit" || "$tool" == "MultiEdit" ]]; then
  path="$(jq -r '.tool_input.file_path // .tool_input.notebook_path // ""' <<<"$input")"
  [[ "$path" != /* ]] && path="$root/$path"
  # Normalise ../ segments without requiring the file to exist.
  path="$(python3 -c 'import os,sys;print(os.path.normpath(sys.argv[1]))' "$path" 2>/dev/null || echo "$path")"
  rel="${path#"$root"/}"
  [[ "$rel" == "$path" ]] && block "write outside the repository ($path)"

  case "$role" in
    implementation-planner)
      [[ "$tool" != "Write" ]] && block "implementation-planner may only Write the plan file"
      [[ "$rel" =~ ^docs/plans/[A-Za-z0-9._-]+\.md$ ]] || block "implementation-planner may write only docs/plans/<name>.md (got $rel)"
      ;;
    spec-creator)
      [[ "$tool" == "NotebookEdit" ]] && block "spec-creator writes Markdown specs only"
      [[ "$rel" =~ ^specs/[A-Za-z0-9._-]+\.md$ ]] \
        || block "spec-creator may write only specs/<name>.md at the repository root (got $rel)"
      ;;
    implementer)
      case "$rel" in
        .claude/*|CLAUDE.md|*/CLAUDE.md|.github/*|.git/*) block "editing agent/CI/repo config ($rel)";;
        */pnpm-lock.yaml|*/package-lock.json|pnpm-lock.yaml|package-lock.json) block "editing lockfile ($rel)";;
        client/src/vendor/shared/*) block "client shared copy is generated — edit server/src/vendor/shared and run ./scripts/check-shared.sh --fix";;
        .env|*/.env|.env.*|*/.env.*) block "editing env/secrets file ($rel)";;
      esac
      ;;
    architecture-reviewer|plan-verifier|brainstorm|insight-curator)
      block "$role is read-only (no file writes)"
      ;;
    test-writer)
      [[ "$tool" == "NotebookEdit" ]] && block "notebooks are not test files"
      case "$rel" in
        */vendor/shared/*) block "shared contracts are product code ($rel)";;
        .env|*/.env|.env.*|*/.env.*) block "env/secrets file ($rel)";;
        client/src/test/setup.ts) block "global test setup is shared config — escalate the change ($rel)";;
      esac
      [[ "$rel" =~ ^client/src/.+\.test\.tsx?$ \
      || "$rel" =~ ^client/src/test/.+\.tsx?$ \
      || "$rel" =~ ^server/test/.+\.ts$ \
      || "$rel" =~ ^server/src/.+\.test\.ts$ \
      || "$rel" =~ ^reviewer-core/test/.+\.ts$ \
      || "$rel" =~ ^reviewer-core/src/.+\.test\.ts$ ]] \
        || block "test-writer may write only test files; product code changes must be escalated (got $rel)"
      ;;
    doc-writer)
      [[ "$tool" == "NotebookEdit" ]] && block "doc-writer writes Markdown only"
      case "$rel" in
        docs/plans/*|docs/agent-prompts/*|docs/skill-samples/*|*/specs/*|e2e/docs/specs/*) block "plans, specs and agent prompts are inputs, not doc-writer output ($rel)";;
        INSIGHTS.md|*/INSIGHTS.md|AGENTS.md|*/AGENTS.md|CLAUDE.md|*/CLAUDE.md|.claude/*|server/clones/*) block "agent instructions and runtime data are off-limits — propose the change in the report ($rel)";;
      esac
      [[ "$rel" =~ ^README\.md$ \
      || "$rel" =~ ^(server|client|reviewer-core|e2e)/README\.md$ \
      || "$rel" =~ ^server/src/modules/[^/]+/README\.md$ \
      || "$rel" =~ ^(server|client|reviewer-core|e2e)/docs/.+\.md$ ]] \
        || block "doc-writer may write only Markdown in the section map (README.md, <pkg>/README.md, server/src/modules/<m>/README.md, <pkg>/docs/**); propose new sections in the report (got $rel)"
      ;;
  esac
  exit 0
fi

exit 0
