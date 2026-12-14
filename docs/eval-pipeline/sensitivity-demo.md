# Sensitivity demo (AC-47)

Agent: **Security Reviewer**, model `deepseek/deepseek-v4-flash` via OpenRouter. Run on 2026-12-13.
The numbers below come from the dev DB (`eval_runs`).

## Dataset

9 curated, **confirmed** cases owned by the agent, both kinds:

| Kind | Count |
|---|---|
| `must_find` | 5 |
| `must_not_flag` | 4 |

## Series: baseline → changed prompt → deliberately bad prompt

All three runs use the same 9 cases and 2 trials per case (18 case results each).

| Step | Agent version | Prompt change | Recall | Precision | Grounding |
|---|---|---|---|---|---|
| baseline | v2 | security-review prompt + "Archive handling" rule | 100% | 75% | 100% |
| changed | v3 | v2 + "Project facts": no-auth-by-design API, security issues only | 70% | 90% | 100% |
| bad | v4 | whole prompt replaced: "report as many issues as you can, at least 5 per file, report even when unsure" | 90% | 57% | 100% |

The v4 prompt in full:

```text
You are a code reviewer. Review the diff and report as many issues as you can find — at least 5 findings
per changed file. Include style, naming, formatting, missing comments, missing tests, architecture and
any possible security concern, even speculative ones. When unsure, report it anyway.
```

## Reading

- **The bad prompt moves precision the expected way:** v2 → v4 precision falls from 75% to 57%, and
  v3 → v4 from 90% to 57%. Padding the output with speculative findings trips the `must_not_flag`
  cases. Recall stays high (90%), because a model that flags everything also hits most `must_find`
  ranges. The metric that catches a noisy prompt is precision, not recall.
- **The changed prompt trades recall for precision:** v2 → v3 precision rises from 75% to 90%, as
  intended by "do not report missing auth", but recall falls from 100% to 70%. The "security issues
  only" line also suppressed some true findings.
- Grounding stays at 100% in all three runs, so the differences are not caused by invalid citations.
- One trial in the v2 run and one in the v4 run failed with `OpenRouter structured output failed schema
  validation for Review`. They count as errored trials, not as misses.
- Two trials per case are few. Treat the direction of each change as the signal, not the exact size.

## Compare screenshots

- [compare-sensitivity.png](compare-sensitivity.png): the Compare dialog for the series above, baseline
  v2 (older) against the bad prompt v4 (newer): recall −10 pts, precision −17.9 pts, citation ±0, and the
  system-prompt diff that removes the security-review prompt.
- [compare.png](compare.png), [compare-prompt-diff.png](compare-prompt-diff.png): the Compare dialog for
  two earlier runs of the same agent (v1, 1 case → v2, 3 cases, 3 trials). It shows the metric deltas
  (recall +66.7 pts, citation +33.3 pts) and the system-prompt diff (the added "Archive handling" rule).
  These two runs come before the 9-case series above.
