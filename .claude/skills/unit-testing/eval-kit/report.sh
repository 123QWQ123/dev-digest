#!/usr/bin/env bash
# Aggregate grading.json/timing.json into benchmark.{json,md} and open the eval viewer.
# Usage: report.sh <workspace>/iteration-N [--static <file.html>]
# Needs the skill-creator skill; set SKILL_CREATOR=<its dir> if it is not found automatically.
set -euo pipefail
IT="$(cd "$1" && pwd)"; shift
NAME=unit-testing
if [ -z "${SKILL_CREATOR:-}" ]; then
  for d in ~/.claude/skills/skill-creator ~/.claude/skills/synced/*/skill-creator; do
    [ -d "$d" ] && { SKILL_CREATOR="$d"; break; }
  done
fi
SC="${SKILL_CREATOR:-}"
[ -d "$SC" ] || { echo "skill-creator not found; set SKILL_CREATOR" >&2; exit 1; }

# aggregate_benchmark rewrites benchmark.json: keep the analyst notes written into the previous one
NOTES="$(python3 -c 'import json,sys;print(json.dumps(json.load(open(sys.argv[1])).get("notes",[])))' "$IT/benchmark.json" 2>/dev/null || echo '[]')"
(cd "$SC" && python3 -m scripts.aggregate_benchmark "$IT" --skill-name "$NAME")
python3 - "$IT/benchmark.json" "$NOTES" <<'PY'
import json, sys
path, old = sys.argv[1], json.loads(sys.argv[2])
b = json.load(open(path))
b["notes"] = b.get("notes", []) + [n for n in old if n not in b.get("notes", [])]
json.dump(b, open(path, "w"), indent=2, ensure_ascii=False)
PY

N="${IT##*-}"; PREV="$(dirname "$IT")/iteration-$((N - 1))"
ARGS=("$IT" --skill-name "$NAME" --benchmark "$IT/benchmark.json")
[ -d "$PREV" ] && ARGS+=(--previous-workspace "$PREV")
if [ "${1:-}" = "--static" ]; then
  python3 "$SC/eval-viewer/generate_review.py" "${ARGS[@]}" --static "$2"
  echo "viewer written to $2"
else
  nohup python3 "$SC/eval-viewer/generate_review.py" "${ARGS[@]}" >/dev/null 2>&1 &
  echo "viewer PID $!  (kill it when done)"
fi
