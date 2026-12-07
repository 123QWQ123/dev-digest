# M3 — Intent card & scope UI (client)

## Goal
Show what the PR is for, where the intent came from, and what the scope filter hid.

## Scope / Non-goals
- In: `IntentCard` on the Overview tab (incl. one automatic derive), the "Out of scope" finding badge and the
  hidden-count line, the Intent section of the run trace drawer, the `review_intent` default in the local
  feature-models mirror, `prIntent` hooks and query key.
- Out: PR Brief (M5) and Blast Radius / Risk areas (M4) from the Overview design, an e2e flow, editing the
  intent by hand, showing the raw PR description.

## Behaviour
- Overview tab: `IntentCard` only — the raw PR description block was removed (decision 2026-12-03: the
  description is an intent source and is one click away via View on GitHub).
- Card: summary quote; IN SCOPE ✓ / OUT OF SCOPE ✕ lists; confidence badge;
  source chips (description, issue #N, plan/spec path; `unresolved` marked); `stale` badge when the PR head
  moved; Re-derive (`POST {force:true}`).
- Auto-derive: the first time the Overview tab opens a PR whose stored intent is `null`, the card sends `POST {}`
  once (shows "Deriving intent…"). An existing intent — even `stale` — is never re-derived automatically;
  refreshing is manual via Re-derive. A failed auto-derive is not retried: the empty state shows the error
  and Derive. (decision 2026-12-03)
- States: skeleton; deriving; empty with Derive (`POST {}`); error; `llm_key_missing` → "Add a <provider> key in
  Settings" link to `/settings/api-keys` (review still runs without intent).
- Findings: "Out of scope" badge on kept findings with `scope === 'out'`; per run "N out-of-scope finding(s)
  hidden" with a link opening the run trace (`?trace=<runId>`).
- Trace drawer: `intent` prompt block with tokens; Intent section (provider/model, confidence, sources +
  status, cache) and the list of findings dropped as `out_of_scope`.
- Settings → Models: `review_intent` default openrouter / deepseek/deepseek-v4-flash (local mirror).
- Hooks: `usePrIntent`, `useDeriveIntent` (`setQueryData`); key `prIntent`; run start and run settle
  invalidate it. Strings in `messages/en/prReview.json` (`intent.*`).

## Acceptance criteria
- `IntentCard.test.tsx`: skeleton, auto-derive once on `null`, no auto-derive when loading / load error / intent exists
  (even stale), deriving state, failed auto-derive → manual Derive, stale + Re-derive (force), missing-key hint.
- `FindingCard.test.tsx`: badge only for `scope: 'out'`. `RunTraceDrawer.test.tsx`: Intent section + dropped list.
- `keys.test.ts`: `["pr-intent", id]`.

## Open questions
- none (2026-12-03: no e2e flow for the card).
