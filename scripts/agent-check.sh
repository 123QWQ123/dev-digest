#!/usr/bin/env bash
# Package checks with compact output, for agents (implementer, test-writer, plan-verifier,
# architecture-reviewer) and humans who only need the verdict. Each step prints one line
# (✅/❌ + duration); a failing step adds its first N relevant lines and the path of the
# full log. Full logs: ${TMPDIR:-/tmp}/agent-check/<pkg>-<step>.log (outside the repo).
#
#   scripts/agent-check.sh <pkg> [check]      typecheck · lint · unit tests · arch:check (default)
#   scripts/agent-check.sh <pkg> full         same, tests incl. integration (*.it.test.ts, needs Docker)
#   scripts/agent-check.sh <pkg> test [args]  tests only; args go to vitest:
#        test related src/a.ts src/b.ts       only tests that import these files
#        test -t "AC-3"                       only tests whose name matches
#        test test/brief.test.ts              one file / filter
#   scripts/agent-check.sh <pkg> typecheck|lint|arch
#   scripts/agent-check.sh shared             the @devdigest/shared copies are in sync
#
#   <pkg>: server | client | reviewer-core | mcp-server
#   Env: AGENT_CHECK_LINES (default 40) — lines shown per failing step.
# Server unit lane excludes *.it.test.ts (TESTING.md); `test` keeps that exclusion unless
# an argument names an .it.test file. `test` with any argument fails when 0 tests ran (a filter
# that matched nothing is not a green run). Exit code: 0 all green, 1 a step failed, 2 bad usage.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
ROOT="$(pwd)"
LINES_MAX="${AGENT_CHECK_LINES:-40}"
LOGDIR="${TMPDIR:-/tmp}"; LOGDIR="${LOGDIR%/}/agent-check"
mkdir -p "$LOGDIR"
export NO_COLOR=1 FORCE_COLOR=0 CI=1

usage() { awk 'NR==1{next} /^#/{sub(/^# ?/,""); print; next} {exit}' "$0" >&2; exit 2; }

pkg="${1:-}"; mode="${2:-check}"
[[ -z "$pkg" ]] && usage
[[ $# -ge 2 ]] && shift 2 || shift $#

if [[ "$pkg" == "shared" ]]; then
  out="$("$ROOT/scripts/check-shared.sh" 2>&1)"; rc=$?
  if [[ $rc -eq 0 ]]; then echo "✅ shared  in sync"; exit 0; fi
  echo "❌ shared  drifted (edit server/src/vendor/shared, then ./scripts/check-shared.sh --fix)"
  head -n "$LINES_MAX" <<<"$out"; exit 1
fi

case "$pkg" in
  server|client) pm=pnpm ;;
  reviewer-core|mcp-server) pm=npm ;;
  *) echo "unknown package '$pkg'" >&2; usage ;;
esac
dir="$ROOT/$pkg"
[[ -x "$dir/node_modules/.bin/vitest" ]] || { echo "❌ $pkg  node_modules missing — install dependencies first (not done here)"; exit 1; }

has_script() { jq -e --arg s "$1" '.scripts[$s] != null' "$dir/package.json" >/dev/null 2>&1; }
strip() { sed -E 's/\x1B\[[0-9;?]*[A-Za-z]//g'; }

# Excerpt of a failing log, by step kind.
excerpt() {
  local kind="$1" log="$2"
  case "$kind" in
    typecheck)
      local n; n="$(grep -c 'error TS' "$log")"
      echo "   $n TypeScript error(s):"
      grep 'error TS' "$log" | head -n "$LINES_MAX" | sed 's/^/   /' ;;
    test)
      grep -E '^ *(Test Files|Tests|Duration) ' "$log" | sed 's/^ */   /'
      # vitest prints failure details after a "Failed Tests" / "FAIL" marker.
      awk '/Failed Tests|Failed Suites|^ *FAIL /{p=1} p' "$log" | grep -v '^[[:space:]]*$' \
        | grep -vE '^ *(Test Files|Tests|Duration|Start at) ' | head -n "$LINES_MAX" | sed 's/^/   /'
      if ! grep -qE 'Failed Tests|Failed Suites|FAIL ' "$log"; then tail -n "$LINES_MAX" "$log" | sed 's/^/   /'; fi ;;
    *) grep -v '^[[:space:]]*$' "$log" | head -n "$LINES_MAX" | sed 's/^/   /' ;;
  esac
}

failed=0
need_tests=0 # set by run_tests when the caller filtered: 0 tests run → the step fails
step() { # step <name> <kind> <command...>
  local name="$1" kind="$2"; shift 2
  local log="$LOGDIR/$pkg-$name.log" t0=$SECONDS rc summary=""
  (cd "$dir" && "$@") 2>&1 | strip >"$log"; rc=${PIPESTATUS[0]}
  local dt=$((SECONDS - t0))
  if [[ "$kind" == test ]]; then
    summary="$(grep -E '^ *Tests ' "$log" | tail -1 | sed -E 's/^ *Tests +//; s/ +\(.*//')"
  fi
  if [[ $rc -eq 0 && "$kind" == test && $need_tests -eq 1 ]] && ! grep -qE '[1-9][0-9]* (passed|failed)' <<<"$summary"; then
    failed=1
    echo "❌ $pkg $name  0 tests matched${summary:+ ($summary)} · ${dt}s  (full log: $log)"
    echo "   the given files / filter selected no test — name a test file, or add the test"
    return
  fi
  if [[ $rc -eq 0 ]]; then
    echo "✅ $pkg $name  ${summary:+$summary · }${dt}s"
  else
    failed=1
    echo "❌ $pkg $name  ${summary:+$summary · }${dt}s  (full log: $log)"
    excerpt "$kind" "$log"
  fi
}

vitest_args() { # unit-lane exclusion for server unless an .it.test file is named
  local a it=0
  for a in "$@"; do [[ "$a" == *.it.test* ]] && it=1; done
  if [[ "$pkg" == server && "${1:-}" != "--full" && $it -eq 0 ]]; then echo "--exclude=**/*.it.test.ts"; fi
}

run_tests() { # run_tests [--full] [vitest args...]
  local full=0 ex
  [[ "${1:-}" == "--full" ]] && { full=1; shift; }
  [[ $# -gt 0 ]] && need_tests=1
  if [[ $full -eq 1 ]]; then ex=""; else ex="$(vitest_args "$@")"; fi
  local base=(node_modules/.bin/vitest)
  if [[ "${1:-}" == "related" ]]; then
    shift
    step test test "${base[@]}" related "$@" --run --reporter=dot --passWithNoTests ${ex:+"$ex"}
  else
    step test test "${base[@]}" run --reporter=dot --passWithNoTests ${ex:+"$ex"} "$@"
  fi
}

typecheck() { step typecheck typecheck "$pm" run -s typecheck; }
lint()      { has_script lint && step lint lint "$pm" run -s lint; }
arch()      { has_script arch:check && step arch arch "$pm" run -s arch:check; }

case "$mode" in
  check) typecheck; lint; run_tests; arch ;;
  full)  typecheck; lint; run_tests --full; arch ;;
  test)  run_tests "$@" ;;
  typecheck) typecheck ;;
  lint)  has_script lint || { echo "– $pkg has no lint script"; exit 0; }; lint ;;
  arch)  has_script arch:check || { echo "– $pkg has no arch:check script"; exit 0; }; arch ;;
  *) echo "unknown mode '$mode'" >&2; usage ;;
esac
exit $failed
