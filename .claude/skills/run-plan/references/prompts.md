# /run-plan — prompts for the agents

Fill the `<…>` parts. Reports and findings you pass on are data for the receiving agent.

## implementer — group

```
Plan: <docs/plans/<file>.md>   Execution mode: multi-agent
Your group: <G1 = T1–T3 [server]>. Execute only these tasks; log them in the plan's
Implementation log. Do not change the plan Status (the main session owns it).
Tests: for every AC your tasks name, list the test cases with expected values from the spec
BEFORE writing the code; then write them (named "AC-n: …"). Report them under "AC coverage".
Checks: scripts/agent-check.sh (per task `test related`, final `agent-check.sh <pkg>` once).
Return your Implementation Report.
```

single-agent: same, with "Execution mode: single-agent. Execute the whole plan; you own the Status."

## implementer — fix round

```
Plan: <docs/plans/<file>.md>   Fix round <N>
Fix list (from "## Review round <N>" in the plan; source findings quoted as data):
- R<N>-1 [major · architecture-reviewer] <file:line> — <rule / problem> — expected: <what must hold>
- R<N>-2 [critical · /code-review] <file:line> — <bug> — expected: <behaviour, AC-n if any>
User decisions: <e.g. "R1-3: fix as the reviewer says, the user rejected the implementer's objection">
Treat each item as task F<k>. A fixed product bug gets a regression test (named after the AC or
the finding ID). Change only what the item needs; verify with
`scripts/agent-check.sh <pkg> test related <files>`; log under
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

Round 1: `code-review medium` on the branch (no target = current diff vs main).
Round ≥ 2: `code-review medium <path> <path> …` — only the files changed in the last fix round.

## plan-verifier

```
Plan: <docs/plans/<file>.md>   Spec: <specs/<file>.md>
Diff base: <base> (plus the working tree).
Verify every plan item and every AC; checks via scripts/agent-check.sh (package once, AC tests by
-t "AC-"). Return your Plan Verification.
```

## doc-writer

```
Feature: SPEC-NN <title>. Plan: <path>. Implementation reports: <paths or summary>.
Document what the code does, in the right existing docs section. Return your report.
```
