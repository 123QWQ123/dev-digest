#!/usr/bin/env bash
# Table-driven self-test for .claude/hooks/agent-guard.sh.
# Each case: role | tool | expected exit (0 allow, 2 block) | command (Bash), subagent_type (Agent)
# or file_path (Write/Edit).
# The last field may itself contain "|".
# Run from anywhere: bash .claude/hooks/tests/agent-guard.test.sh
set -u
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
hook="$root/.claude/hooks/agent-guard.sh"

cases=$(cat <<'EOF'
# --- regression: implementation-planner (was planner)
implementation-planner|Bash|2|scripts/agent-check.sh client test
implementation-planner|Write|0|docs/plans/x.md
implementation-planner|Write|2|server/src/a.ts
implementation-planner|Write|2|server/specs/x.md
implementation-planner|Write|2|specs/m5-x.md
implementation-planner|Write|2|e2e/docs/specs/x.md
implementation-planner|Edit|2|docs/plans/x.md
implementation-planner|Bash|2|pnpm test
implementation-planner|Bash|0|rg -n foo server/src
planner|Write|2|docs/plans/x.md
# --- spec-creator
spec-creator|Write|0|specs/2026-12-09-pr-brief.md
spec-creator|Edit|0|specs/README.md
spec-creator|Write|0|specs/2026-12-09-pr-brief.research.md
spec-creator|Write|2|.claude/skills/sdd-spec/SKILL.md
spec-creator|Bash|0|date +%F
spec-creator|Bash|0|find server/src/modules/intent -name 'INSIGHTS*.md' -not -path '*/node_modules/*'
spec-creator|Bash|0|git status --short
spec-creator|Bash|2|./scripts/agent-check.sh server
spec-creator|Write|2|specs/sub/x.md
spec-creator|Write|2|specs/../server/src/a.ts
spec-creator|Write|2|server/specs/m5-x.md
spec-creator|Write|2|e2e/docs/specs/09-x.md
spec-creator|Write|2|docs/plans/x.md
spec-creator|Write|2|docs/designs/x.md
spec-creator|Write|2|server/src/a.ts
spec-creator|Write|2|server/INSIGHTS.md
spec-creator|Write|2|.claude/agents/x.md
spec-creator|NotebookEdit|2|specs/x.ipynb
spec-creator|Bash|0|rg -n foo server/src
spec-creator|Bash|0|git log --oneline -5
spec-creator|Bash|2|pnpm test
spec-creator|Bash|2|curl http://127.0.0.1:3001/agents
spec-creator|Bash|2|echo x > specs/x.md
spec-creator|Bash|2|git commit -m x
spec-creator|Agent|0|researcher
spec-creator|Agent|2|implementer
spec-creator|Agent|2|
implementation-planner|Agent|0|researcher
implementation-planner|Agent|2|spec-creator
implementer|Agent|2|researcher
test-writer|Agent|2|researcher
# --- regression: implementer
implementer|Edit|0|server/src/a.ts
implementer|Edit|2|.claude/agents/x.md
implementer|Edit|2|client/src/vendor/shared/a.ts
implementer|Bash|2|git commit -m x
implementer|Bash|0|cd server && pnpm test
implementer|Bash|0|./scripts/agent-check.sh server
implementer|Bash|0|./scripts/agent-check.sh client test related src/app/page.tsx
# --- role validation (fail-closed)
foo|Bash|2|ls
|Bash|2|ls
foo|Write|2|docs/x.md
# --- test-writer: writes
test-writer|Write|0|client/src/components/x/X.test.tsx
test-writer|Write|0|client/src/lib/a.test.ts
test-writer|Write|0|client/src/test/render-helpers.tsx
test-writer|Write|0|server/test/x.test.ts
test-writer|Write|0|server/test/helpers/x.ts
test-writer|Write|0|server/src/modules/reviews/a.test.ts
test-writer|Write|0|reviewer-core/test/x.test.ts
test-writer|Edit|2|server/src/adapters/mocks.ts
test-writer|Edit|2|client/src/components/x/X.tsx
test-writer|Edit|2|client/src/test/setup.ts
test-writer|Write|2|client/src/vendor/shared/x.test.ts
test-writer|Write|2|server/src/vendor/shared/x.test.ts
test-writer|Write|2|server/test/../src/a.ts
test-writer|Write|2|.claude/agents/x.md
test-writer|Write|2|server/test/.env.ts
test-writer|Write|2|server/test/.env
test-writer|Write|2|e2e/specs/x.flow.json
test-writer|NotebookEdit|2|server/test/x.ipynb
# --- test-writer: shell
test-writer|Bash|0|cd client && pnpm vitest run RunHistory
test-writer|Bash|0|cd server && pnpm test
test-writer|Bash|0|pnpm typecheck
test-writer|Bash|0|./scripts/agent-check.sh server test -t 'AC-3'
test-writer|Bash|0|npm test
test-writer|Bash|0|git diff --stat
test-writer|Bash|2|pnpm test -- -u
test-writer|Bash|2|pnpm vitest run --update
test-writer|Bash|2|pnpm vitest --watch
test-writer|Bash|2|pnpm lint --fix
test-writer|Bash|2|pnpm build
test-writer|Bash|2|pnpm run dev
test-writer|Bash|2|echo x > server/src/a.ts
test-writer|Bash|2|sed -i '' s/a/b/ f
test-writer|Bash|2|node -e 1
test-writer|Bash|2|python3 -c 1
test-writer|Bash|2|rm server/test/x.test.ts
test-writer|Bash|2|pnpm add msw
test-writer|Bash|2|git stash
# --- architecture-reviewer
architecture-reviewer|Bash|0|cd server && pnpm arch:check
architecture-reviewer|Bash|0|cd client && pnpm run arch:check
architecture-reviewer|Bash|0|pnpm depcruise src --config .dependency-cruiser.cjs --output-type err
architecture-reviewer|Bash|0|pnpm depcruise src --config .dependency-cruiser.cjs --output-type json
architecture-reviewer|Bash|0|./scripts/check-shared.sh
architecture-reviewer|Bash|0|./scripts/agent-check.sh server arch
architecture-reviewer|Bash|0|scripts/agent-check.sh shared
architecture-reviewer|Bash|2|./scripts/agent-check.sh server
architecture-reviewer|Bash|2|./scripts/agent-check.sh server test
architecture-reviewer|Bash|0|git diff main -- server
architecture-reviewer|Bash|0|git -C server log --oneline -5
architecture-reviewer|Bash|0|git merge-base origin/main HEAD
architecture-reviewer|Bash|0|rg -n 'from "a|b"' server/src | head -20
architecture-reviewer|Bash|0|grep -rn "->" server/src 2>/dev/null
architecture-reviewer|Bash|0|sed -n '1,40p' server/src/app.ts
architecture-reviewer|Bash|0|find server/src -name '*.ts' | wc -l
architecture-reviewer|Bash|2|pnpm arch:baseline
architecture-reviewer|Bash|2|pnpm depcruise-baseline
architecture-reviewer|Bash|2|pnpm depcruise src --config .dependency-cruiser.cjs --output-to f
architecture-reviewer|Bash|2|./scripts/check-shared.sh --fix
architecture-reviewer|Bash|2|git diff --output=f
architecture-reviewer|Bash|2|git -c core.pager=x log
architecture-reviewer|Bash|2|git checkout main
architecture-reviewer|Bash|2|find . -delete
architecture-reviewer|Bash|2|find . -name x -exec rm {} ;
architecture-reviewer|Bash|2|rg x $(pwd)
architecture-reviewer|Bash|2|cat a | tee b
architecture-reviewer|Bash|2|cat a > b
architecture-reviewer|Bash|2|sed -i '' s/a/b/ f
architecture-reviewer|Bash|2|sed -n 's/a/b/w out' f
architecture-reviewer|Bash|2|sort -o out f
architecture-reviewer|Bash|2|pnpm test
architecture-reviewer|Bash|2|node x.js
architecture-reviewer|Bash|2|awk '{print}' f
architecture-reviewer|Write|2|docs/x.md
architecture-reviewer|Bash|0|git diff --name-only main | sort | uniq -c
architecture-reviewer|Bash|0|uniq -c f
architecture-reviewer|Bash|2|uniq in out
architecture-reviewer|Bash|2|git log --open-files-in-pager
architecture-reviewer|Bash|0|grep -cE '^\| `(implementation-planner|implementer)` ' README.md
architecture-reviewer|Bash|2|grep -c "`id`" f
architecture-reviewer|Bash|2|bash .claude/hooks/tests/agent-guard.test.sh
architecture-reviewer|Edit|2|server/src/a.ts
# --- plan-verifier
plan-verifier|Bash|0|cd client && pnpm test
plan-verifier|Bash|0|cd server && pnpm typecheck && pnpm arch:check
plan-verifier|Bash|0|cd client && pnpm vitest run RunHistory
plan-verifier|Bash|0|./scripts/agent-check.sh client
plan-verifier|Bash|0|./scripts/agent-check.sh server test -t 'AC-1'
plan-verifier|Bash|2|./scripts/agent-check.sh server > out.txt
plan-verifier|Bash|0|cd reviewer-core && npm run typecheck
plan-verifier|Bash|0|git diff --name-only main
plan-verifier|Bash|2|pnpm vitest run x -u
plan-verifier|Bash|2|pnpm lint --fix
plan-verifier|Bash|2|pnpm build
plan-verifier|Bash|2|pnpm arch:baseline
plan-verifier|Edit|2|docs/plans/x.md
plan-verifier|Write|2|server/src/a.ts
plan-verifier|Bash|0|bash .claude/hooks/tests/agent-guard.test.sh; echo "exit=$?"
plan-verifier|Bash|0|bash -n .claude/hooks/agent-guard.sh
plan-verifier|Bash|2|bash -c 'touch x'
plan-verifier|Bash|2|bash x.sh
# --- doc-writer
doc-writer|Write|0|README.md
doc-writer|Write|0|server/README.md
doc-writer|Write|0|server/docs/run-lifecycle.md
doc-writer|Write|0|client/docs/adr/0001-x.md
doc-writer|Write|0|server/src/modules/repo-intel/README.md
doc-writer|Write|2|server/specs/x.md
doc-writer|Write|2|e2e/docs/specs/x.md
doc-writer|Write|2|docs/plans/x.md
doc-writer|Write|2|docs/agent-prompts/x.md
doc-writer|Write|2|server/AGENTS.md
doc-writer|Write|2|server/INSIGHTS.md
doc-writer|Write|2|CLAUDE.md
doc-writer|Write|2|server/docs/x.ts
doc-writer|Write|2|docs/new-section/x.md
doc-writer|Write|2|server/src/modules/a/b/README.md
doc-writer|Write|2|server/src/app.ts
doc-writer|Bash|0|grep -rn x server/src
doc-writer|Bash|0|git log --oneline -3
doc-writer|Bash|2|pnpm test
doc-writer|Bash|2|echo x > server/README.md
# --- brainstorm
brainstorm|Bash|0|rg -n agent_runs server/src | head -20
brainstorm|Bash|0|git log --oneline -5 -- server/src/db
brainstorm|Bash|2|pnpm test
brainstorm|Bash|2|echo x > notes.md
brainstorm|Write|2|docs/plans/x.md
brainstorm|Edit|2|server/INSIGHTS.md
# --- insight-curator (read-only)
insight-curator|Bash|0|find . -name 'INSIGHTS*.md' -not -path '*/node_modules/*'
insight-curator|Bash|0|git log -S 'latestRoundCost' --oneline -3
insight-curator|Bash|0|sed -n '1,40p' server/INSIGHTS.md
insight-curator|Edit|2|server/INSIGHTS.md
insight-curator|Write|2|server/INSIGHTS-skills.md
insight-curator|Write|2|.claude/skills/new-skill/SKILL.md
insight-curator|Edit|2|server/README.md
insight-curator|Edit|2|server/specs/x.md
insight-curator|Bash|2|sed -i '' '/x/d' server/INSIGHTS.md
insight-curator|Bash|2|echo x >> server/INSIGHTS.md
insight-curator|Bash|2|rm server/INSIGHTS.md
insight-curator|Bash|2|pnpm test
EOF
)

pass=0; fail=0
while IFS='|' read -r role tool expected arg; do
  [[ -z "$tool" || "$role" == \#* ]] && continue
  if [[ "$tool" == "Bash" ]]; then
    json="$(jq -nc --arg t "$tool" --arg c "$arg" '{tool_name:$t, tool_input:{command:$c}}')"
  elif [[ "$tool" == "Agent" ]]; then
    json="$(jq -nc --arg t "$tool" --arg s "$arg" '{tool_name:$t, tool_input:{subagent_type:$s, prompt:"q"}}')"
  else
    json="$(jq -nc --arg t "$tool" --arg p "$arg" '{tool_name:$t, tool_input:{file_path:$p, notebook_path:$p}}')"
  fi
  CLAUDE_PROJECT_DIR="$root" "$hook" "$role" <<<"$json" >/dev/null 2>&1
  got=$?
  if [[ "$got" == "$expected" ]]; then
    pass=$((pass+1))
  else
    fail=$((fail+1)); echo "FAIL [$role] $tool '$arg' → expected $expected, got $got"
  fi
done <<<"$cases"

echo "agent-guard self-test: $pass passed, $fail failed"
[[ $fail == 0 ]]
