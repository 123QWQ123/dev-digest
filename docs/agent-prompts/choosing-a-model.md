# What model to choose

A guide to picking the LLM behind a reviewer agent. The model is set per agent
(`agents.provider` + `agents.model`); the seed defaults every built-in agent to
`openrouter` / `deepseek/deepseek-v4-flash`. You can change it per agent in the
studio (the model dropdown) or via `PUT /agents/:id { "model": "…" }`.

## Why the model matters

The prompts (see [`README.md`](./README.md)) tell the model *what* to do; the model
decides *how well*. The cheap default (`deepseek-v4-flash`) is fast and nearly free
but, even with good prompts, tends to:

- **inflate severity** — calling a 2-query sequence or an intended feature
  `CRITICAL`, which turns harmless PRs into blockers;
- **reason inconsistently** — occasionally shipping a finding whose own rationale
  concludes "there is no bug";
- **over-pattern-match** — e.g. labelling a plain REST read as a "lethal trifecta".

A stronger model spends more per run but calibrates severity, follows the
verdict/severity rubric, and produces far fewer false positives. For a review gate,
fewer false blockers is usually worth a few cents.

## Cost per run

A single-pass review of a small/medium PR is roughly **~12k input + ~1.5k output
tokens** (observed: 9k–17k total). The `$/run` column below uses that estimate —
bigger diffs scale up linearly. Prices are OpenRouter list prices (USD per 1M
tokens) as surfaced by the studio's model list; verify live before relying on them.

| Model | in / out ($/M) | ~$/run | Notes |
|---|---|---|---|
| `deepseek/deepseek-v4-flash` *(current default)* | 0.09 / 0.18 | **~$0.0015** | Fast, nearly free. Severity inflation + weak instruction-following. |
| `anthropic/claude-haiku-5.5` | 0.10 / 0.50 | ~$0.002 | Cheapest Claude. Not yet compared on our reviews — A/B it before relying on it. |
| `deepseek/deepseek-v3.2` | 0.28 / 0.42 | ~$0.004 | Cheap step up, decent reasoning. |
| `deepseek/deepseek-chat-v3.1` | 0.25 / 0.95 | ~$0.004 | Solid budget reviewer. |
| **`deepseek/deepseek-v4-pro`** ⭐ | 0.53 / 1.56 | **~$0.009** | **Best cheap upgrade.** Same family/provider → drop-in (no prompt or format change), 1M context, clearly stronger reasoning. Start here. |
| `openai/gpt-4.1` | 2 / 8 | ~$0.035 | Reliable instruction-following. |
| **`anthropic/claude-sonnet-5.5`** ⭐ | 2 / 10 | **~$0.04** | **Quality benchmark candidate.** Successor of `claude-sonnet-4.6` (3 / 15), which had the best severity calibration and lowest false-positive rate here; 5.5 itself is not yet compared on our reviews. |
| `anthropic/claude-opus-5.5` | 4 / 20 | ~$0.08 | Top-tier reasoning; overkill for routine review, useful as a gold-standard reference. |

Prices checked against the OpenRouter model list on 2026-12-11. Claude 4.7 and later
accept only default sampling: the OpenRouter provider sends them no `temperature`
(`reviewer-core/src/llm/openrouter.ts`, `acceptsTemperature`).

(Even the priciest row stays under 10 cents/run — trivial for evaluating quality.)

## Recommendation

1. **Cheap, low-risk upgrade → `deepseek/deepseek-v4-pro`.** Only the `model` field
   changes; everything else (prompts, structured output, context) is identical. This
   alone should remove most of the severity-inflation wobble. ~4× the cost, still a
   fraction of a cent per run.
2. **Quality benchmark → `anthropic/claude-sonnet-5.5`.** Switch one agent to it and
   compare side by side. If the quality jump is worth ~$0.04/run for your use, make
   it the default for the gating agents (e.g. Security).
3. **Mixed strategy.** Cheap model for advisory/Performance passes, a strong model
   for the agent that actually blocks merge (Security). Cost follows importance.

## How to A/B test

1. Point one agent at the new model (studio model dropdown, or `PUT /agents/:id`).
2. Re-run all agents on the same PR (`POST /pulls/:id/review { "all": true }` or the
   **Run Review** button).
3. Compare the runs in the timeline + the raw model output in each run's trace
   (`run_traces.raw_output`). Look at: were the findings real, was severity honest,
   did the verdict match the findings, any duplicates or false trifecta?

Because `score` and the merge gate are derived deterministically from the grounded
findings (not the model's self-report), the comparison is apples-to-apples across
models — only the findings and their severities change.
