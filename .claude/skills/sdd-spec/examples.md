# Bad → good ACs (DevDigest)

| Bad | Problem | Good |
|---|---|---|
| The brief must load fast. | untestable word, no unit | **AC-1** (verify: analysis) WHEN the Overview tab opens for a PR whose brief exists, the tab shall render the brief within 1 s (p95, local stack). |
| The system should show the brief and allow regenerating it. | two reactions, vague system | **AC-2** WHEN the Overview tab opens for a PR whose brief exists, the PR Brief card shall show the brief. **AC-3** WHEN the user clicks "Regenerate", the PR Brief card shall request a new brief. |
| Handle errors gracefully. | no condition, no reaction | **AC-4** IF `POST /pulls/:id/brief` fails, THEN the PR Brief card shall show the error message key `brief.error` with a "Retry" button. |
| Use React Query to cache the brief for 5 minutes. | implementation | **AC-5** WHILE a brief for the current head SHA exists, the PR Brief card shall not start a new LLM call when the tab is reopened. |
| The brief works on big repos. | vague wish | **AC-6** IF the PR diff exceeds 8 000 model input tokens, THEN the brief generator shall build the brief from the per-file summaries only and the card shall show the "partial" badge. |
| Show a nice empty state. | untestable | **AC-7** IF the PR has no intent and no blast radius, THEN the PR Brief card shall show the empty state with the action "Derive intent". |
| The LLM shall not hallucinate file paths. | not checkable as stated | **AC-8** The brief generator shall drop every file path in the model output that is not in the PR's changed-file list or the repo index. |
| Must follow onion architecture. | project rule, not behaviour | — not an AC (enforced by `arch:check`); leave it to the plan. |
| WHEN the user clicks the button, the system shall respond appropriately. | which button, which response | name the control and the exact response (text key, state, request). |

## Typical rewrites

- "and" → split; "or" → decide with the user or split into an optional-feature AC.
- "should" / "must" / "will" → `shall`.
- A number without a unit → add the unit (tokens, ms, items, characters, files).
- "error" → which error (HTTP status, provider timeout, invalid model output) and what the user sees.
