# unit-testing skill — eval kit

Measures whether the `unit-testing` skill changes the tests an agent writes: each case runs
**with the skill** and as a **baseline** (no skill, or a snapshot of the previous skill), then the
runs are graded and compared in the skill-creator viewer.

## Layout

```
.claude/skills/
├── unit-testing/
│   ├── SKILL.md
│   ├── evals/                      # test cases (`claude plugin eval` format)
│   │   └── <case>/
│   │       ├── prompt.md           # settings block + the user's prompt
│   │       ├── case.yaml           # name + expected outcome
│   │       ├── place-files.sh      # copies files/ into the CLI sandbox
│   │       ├── files/<fixture>.ts  # function to test — no hint comments
│   │       └── graders/NN-<slug>.md  # one assertion per file
│   └── eval-kit/                   # this folder: the scripts
│       ├── prepare.py              # create iteration-N + run prompts
│       ├── record_timing.py        # save tokens/duration of a run
│       ├── grade.py                # regex + code + LLM judge → grading.json
│       └── report.sh               # benchmark + viewer
└── unit-testing-workspace/         # results, git-ignored
    ├── node_modules -> ../../../reviewer-core/node_modules   # vitest for the runs
    └── iteration-N/<case>/{eval_metadata.json, with_skill/, without_skill/ | old_skill/}
```

Fixtures are standalone `.ts` files; the runs execute them with reviewer-core's vitest
(`npm ci` in `reviewer-core/` once).

## Run an iteration

1. **Prepare** — `python3 .claude/skills/unit-testing/eval-kit/prepare.py`
   Options: `--cases a,b`, `--runs 3` (variance), `--baseline old_skill` (compare against a snapshot of the
   current skill before you edit it), `--iteration N`.
2. **Run** — in Claude Code, spawn one subagent per `run_prompt.md` in the iteration, **all in the same turn**
   (`general-purpose`, same model for every run), passing the file's text as the prompt.
3. **Timing** — on each completion notification:
   `eval-kit/record_timing.py <run-dir> <total_tokens> <duration_ms>`.
4. **Grade** — `eval-kit/grade.py <workspace>/iteration-N` (see *Graders* below). Prints pass/fail per run
   and the judge's remarks on the evals. `--no-llm` grades only regex + code (free);
   `--judge-model haiku|sonnet|opus` (default sonnet); `--rejudge` ignores the cached verdict.
5. **Report** — `eval-kit/report.sh <workspace>/iteration-N` (or `--static out.html`). Writes
   `benchmark.json` / `benchmark.md` and opens the viewer; from iteration 2 it shows the previous one too.
   Add observations to `notes` in `benchmark.json` (non-discriminating assertions, cost, surprises).

## Graders: who decides

Each `graders/NN-<slug>.md` is one assertion, decided by exactly one of:

| Kind | When | How `grade.py` decides | How `claude plugin eval` decides |
|---|---|---|---|
| **regex** | the fact is visible as text in the run's files | `type: regex`, `target: files`, `pattern`, `match: contains \| not_contains \| count:N`, optional `flags` — evaluated the same way | the same regex |
| **code** | only what no regex can see — today just `tests-pass` (it has to run vitest) | `CODE_CHECKS[<slug>]` in `grade.py` | `type: llm` judge reading the trace (CLI has no code graders) |
| **llm** | needs judgement: comment quality, coverage of the contract, behaviour vs internals | one `claude -p` call per run with all such assertions + fixture + tests + vitest output; cached in `<run>/llm_judgement.json` | its own `type: llm` judge (`--judge-model`, default haiku) |

Evidence in `grading.json` starts with `[regex]`, `[code]` or `[llm]`. A `type: llm` grader whose slug is in
`CODE_CHECKS` is decided by code here; any other is sent to the judge.

Rule: **mechanical → regex, meaning → llm**; code only when the check has to execute something.
Regex graders scan *all* files of the run, fixtures included: a pattern must not occur in the fixture, or
use `count:N` for the fixture's own occurrences (`no-real-now-in-tests` expects exactly the 2 `Date.now()`
of `review-age.ts`). `flags: m` / `flags: s` for line anchors / multi-line spans. Patterns are written to
run the same in Python `re` and JavaScript `RegExp` (lookaheads fine, no lookbehind, no named groups);
check a new one against both and against a deliberately bad snippet before relying on it.

## Add a case

1. `evals/<case-name>/files/<name>.ts` — a small realistic function. No comments that hint at how to test it.
2. `prompt.md`, `case.yaml`, `place-files.sh` — copy from an existing case, change the prompt, the
   `name` and `expected_outcome`, and the `Input files:` line.
3. `graders/NN-<slug>.md` — one statement each; pick the kind from the table above. Copy the
   front matter from an existing grader of that kind. For a new code check add `def my_slug(c)` returning
   `(passed, evidence)` to `CODE_CHECKS` (slug `my-slug`); `c` has `src` (tests), `fixtures`, `vitest`.
   Check that the CLI still loads the cases: it rejects unknown front-matter keys (e.g. `focus` on regex).

A good case makes the skill matter: aim the graders at rules an agent would not follow on its own
(in iteration 1 only `every-expect-commented` and `comments-state-behaviour` separated the configurations).

## Same cases without this kit

From `.claude/skills/unit-testing/`: `claude plugin eval . --allow-tools Write,Edit,Bash --scaffold`
(real, billed runs; the CLI writes its own report under `evals/results/`).
