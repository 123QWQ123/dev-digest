# EARS acceptance criteria

| Pattern | Form | Use for |
|---|---|---|
| Ubiquitous | The `<system>` shall `<response>`. | always-true properties |
| Event-driven | WHEN `<trigger>`, the `<system>` shall `<response>`. | user action, API call, job event |
| State-driven | WHILE `<state>`, the `<system>` shall `<response>`. | loading, running, disabled, offline |
| Unwanted behaviour | IF `<condition>`, THEN the `<system>` shall `<response>`. | errors, failures, bad input, limits |
| Optional feature | WHERE `<feature is enabled>`, the `<system>` shall `<response>`. | settings, flags, optional integrations |

Patterns can combine once: `WHILE <state>, WHEN <trigger>, the … shall …`. More than one combination
means the AC should be split.

`<system>` is a concrete, observable part: "the PR Overview tab", "`GET /pulls/:id/brief`", "the brief
generator", "the MCP tool `get_findings`". Never "the system" when a narrower part exists.

## Rules — every AC is

- **atomic** — one checkable thing, one `shall`; "and" between two reactions → two ACs;
- **testable** — the condition and the expected reaction are exact: status code, visible text key,
  field name, count, limit with its unit. Banned words: fast, quickly, correctly, properly,
  user-friendly, appropriate, intuitive, robust, seamless, etc., as needed, if possible;
- **consistent** — no conflict with another AC, a non-goal, an approved spec or a verified fact;
- **behaviour, not implementation** — no file names, functions, components or libraries unless they
  are the external contract (an API route, an MCP tool, a DB column another feature reads);
- **traceable** — stable `AC-n`, a verification method (`test` / `inspection` / `demonstration` /
  `analysis`), and every Unwanted-behaviour AC names what the user sees.

A project rule from AGENTS.md (e.g. "API binds to 127.0.0.1") is not automatically an AC; do not
copy rules into the spec unless this feature changes or newly depends on them.

## Coverage heuristics

- Each event-driven AC usually needs an unwanted-behaviour sibling (what if the trigger fails?).
- Each async action needs a state-driven AC for "while in progress" (disabled control, progress).
- Each list needs: empty, one, many (limit + what happens past it), and sort order.
- Each LLM call needs: success, invalid / partial model output, provider error, budget exceeded —
  see [llm-feature.md](llm-feature.md).
