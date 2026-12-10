# Ledger template

Header for a new `docs/retros/ledger.md`:

```markdown
# Workflow retros — ledger

Append-only. One block per `/workflow-retro` run (newest last). Written by the `workflow-retro` skill.
```

One block per run:

```markdown
## <YYYY-MM-DD> · <workflow, e.g. /run-plan docs/plans/…> · session <first 8 chars>
| Metric | Value |
|---|---|
| Agent runs | <n> (<type ×n, …>) · parallel groups: <…> |
| Tokens (input / cache write / cache read / output) | <…> · source: deep logs / in-context (partial) |
| By model | <model: tokens, …> |
| Cache efficiency | <x %> |
| Duration | <wall time> |
| Review rounds · findings | <n> · fixed <a> / deferred <b> / regressions from fixes <c> |
| AC coverage | <met>/<total> |

- Went well: …
- Hard: …
- Proposals: 1) <change> → <file> … (status: proposed)
```
