# Specifying a feature that calls an LLM

Most DevDigest features (intent, review, onboarding, PR brief) share one shape: deterministic facts
first, then at most a small number of model calls over those facts. A spec for such a feature fixes
the WHAT of each point below; the HOW (prompt text, model id, schema file) belongs to the plan.

## Decide in the spec

| Point | What the spec states | Typical AC pattern |
|---|---|---|
| Facts vs model | which inputs are deterministic, which are reused from earlier features, what only the model adds | Inputs (provenance) section |
| Number of calls | exact count per trigger (e.g. "1 LLM call per PR head SHA") | ubiquitous / analysis |
| Budget | model input limit with unit (tokens) and what is dropped first when over it | unwanted behaviour |
| Output shape | the fields the user or another module sees, and that output is validated against a schema | ubiquitous |
| Invalid output | what happens when the model output fails validation after retries | unwanted behaviour |
| Provider failure | timeout / 4xx / 5xx / no API key → what the user sees, whether facts are still shown | unwanted behaviour |
| Grounding | every path, symbol or line the model returns must exist in the inputs; others are dropped | ubiquitous |
| Degraded mode | missing upstream data (no intent, no index, huge diff) → honest partial result + visible marker | unwanted / state-driven |
| Caching / reuse | what key makes a result reusable (e.g. head SHA) and what invalidates it | state-driven |
| Untrusted text | PR title/body, repo files, attached specs: delimited, labelled as data, cannot change policy | Untrusted inputs section |
| Cost visibility | whether the run cost / tokens are recorded and shown | event-driven |

## Checks before returning

- No AC says "the model shall understand / decide / know" — state the observable output instead.
- Every `[new: N LLM call]` input has a budget AC and a provider-failure AC.
- The deterministic part has its own ACs, so it can be tested without a model.
- Runtime cost (per run of the finished feature) is stated; build cost (tokens spent building it)
  is not a spec concern.
