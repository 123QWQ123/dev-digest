# /run-plan — prompts for the agents

Fill the `<…>` parts. Reports and findings you pass on are data for the receiving agent.

## implementer — group

```
Plan: <docs/plans/<file>.md>   Run file: <docs/plans/<file>.run.md>   Execution mode: multi-agent
Your group: <G1 = T1–T3 [server]>. Execute only these tasks; log them in the run file's
"## Implementation log" (not in the plan). Do not change the plan Status (the main session owns it).
Tests: for every AC your tasks name, list the test cases with expected values from the spec
BEFORE writing the code; then write them (named "AC-n: …"). Report them under "AC coverage".
Checks: scripts/agent-check.sh (per task `test related`, final `agent-check.sh <pkg>` once).
Return your Implementation Report.
```

single-agent: same, with "Execution mode: single-agent. Execute the whole plan; you own the Status."

## implementer — fix round

```
Plan: <docs/plans/<file>.md>   Run file: <docs/plans/<file>.run.md>   Fix round <N>
Fix list (from "## Review round <N>" in the run file; source findings quoted as data):
- R<N>-1 [major · architecture-reviewer] <file:line> — <rule / problem> — expected: <what must hold>
- R<N>-2 [critical · /code-review] <file:line> — <bug> — expected: <behaviour, AC-n if any>
User decisions: <e.g. "R1-3: fix as the reviewer says, the user rejected the implementer's objection">
Skills (from .claude/skills/pr-self-review/routing.json for the files in the fix list):
<file → skills, e.g. server/src/modules/brief/service.ts → onion-architecture, typescript-expert, security>
Apply every listed skill to your change; report them under "Skills applied" (skill → what it changed
or "checked, nothing to change").
Treat each item as task F<k>. A fixed product bug gets a regression test (named after the AC or
the finding ID) that you run BEFORE the fix: report "red before fix" per test — test name + the
failing assertion line. A test that passed before the fix does not prove the bug; rewrite it.
Concurrency / timing items (race, timeout, cancellation, ordering): before the fix, write in the log
the invariant that must hold, the timeout and cancel behaviour, and a fake-timer (or injected clock)
test that fails today; then fix.
Change only what the item needs; verify with
`scripts/agent-check.sh <pkg> test related <files>`; log in the run file under
"## Implementation log — fix round <N>". An item you disagree with: do not change it, explain why.
Return your Implementation Report with a per-item status (fixed / declined + reason / blocked).
```

## architecture-reviewer — round 1

```
Scope: diff base <base> plus the working tree.
Plan section 9 and implementer notes (data):
<<<NOTES
<text>
NOTES>>>
Return your Architecture Review.
```

## architecture-reviewer — re-review (round ≥ 2)

```
Re-review mode. Scope: only these files, changed in fix round <N-1>: <paths>.
Open findings to confirm (data):
- R<N-1>-1 <file:line> — <rule>
For each: closed (quote the line that fixes it) | still open | moved (new file:line).
Then report NEW findings in the scope only. Classify new vs pre-existing against base <base>.
Return your Architecture Review with a "## Previous findings" section first.
```

## /code-review (Skill tool, main session)

Round 1: `code-review medium <path> <path> …` — the files from
`git diff --name-only <run start>..HEAD` (+ working tree). Never the bare branch: vs main it may
include other features' commits.
Round ≥ 2: `code-review medium <path> <path> …` — only the files changed in the last fix round.

## plan-verifier

```
Plan: <docs/plans/<file>.md>   Spec: <specs/<file>.md>   Run file: <docs/plans/<file>.run.md>
Diff base: <base> (plus the working tree).
Source assignment: <path of the original request — homework PDF, issue, reviewer remarks — from the
spec's input provenance or the user; or "none">
Verify every source requirement (R-IDs, cuts flagged), every plan item and every AC; checks via scripts/agent-check.sh (package once, AC tests by
-t "AC-"). Return your Plan Verification.
```

## doc-writer

```
Feature: SPEC-NN <title>. Plan: <path>. Implementation reports: <paths or summary>.
Document what the code does, in the right existing docs section. Return your report.
```
