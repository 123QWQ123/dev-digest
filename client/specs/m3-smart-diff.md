# M3 — Smart Diff (client)

## Goal
Files changed reads in role order and shows where the latest review round found problems: per group, per file and
under the exact line.

## Scope / Non-goals
- In: Smart / Original order toggle, role groups, `● N` group counter, file dot, line stripe + severity label,
  inline FindingCard with Accept/Dismiss, unanchored-findings block, shared Show/Hide comments toggle, empty state.
- Out: Findings/Agent runs tab changes, large-PR split banner, pseudocode summaries, new e2e flow.

## Behaviour
- Data: `useSmartDiff(prId)` (`GET /pulls/:id/smart-diff`, key `["pr-smart-diff", prId]`) for groups and counters;
  `usePrReviews(prId)` filtered by the server's `round_review_ids` (no client copy of the latest-round rule) for the cards; `useFindingAction` for Accept/Dismiss.
- Order: `?order=original` → GitHub flat list; default (no param) → Smart. While smart-diff loads/fails, or its file
  set no longer matches the PR detail, the tab shows Original order.
- Groups: Core · Tests · Wiring · Docs · Boilerplate, each with colour, label, hint, "N files". Docs and Boilerplate
  start collapsed UNLESS they have files with findings (then open, until the user toggles the group); others open;
  files inside auto-expand when ≤ 200 changed lines. Empty group: muted header, "0 files", not expandable. Group
  header is sticky while scrolling its files and has a "Collapse / Expand all files" button for its FileCards.
- Counters: `● N` = number of files in the group with ≥ 1 non-dismissed latest-round finding (from `finding_lines`).
  Shown only when N > 0 (like the prototype: a group without findings shows just "N files"). Before any review: a quiet
  "Review not run yet" caption in the toolbar.
- File: a dot (no number) next to the path when it has counted findings, separate from the GitHub comment counter.
- Line: the row at `RIGHT:start_line` gets a left stripe in the top severity's colour and a right label
  CRITICAL → "blocker", WARNING → "warning", SUGGESTION → "suggestion". Under it: the FindingCard (severity, title,
  rationale, suggestion, Accept/Dismiss), expanded by default, collapsible by clicking its header.
- Findings whose line isn't in the patch → a "N findings not on a changed line" block at the end of the file.
- Dismissed: card rendered muted; no dot, no stripe, not counted.
- Show/Hide comments: one toggle (default **shown**) hides GitHub threads AND finding cards (inline + unanchored);
  stripe and label stay. Button count = GitHub comments + finding cards.
- Freshness: Run review / finding action / run delete / a run settling (live runs → 0) invalidate `reviews` and
  `pr-smart-diff`, so counters update without a reload.
- All strings: `messages/en/prReview.json` → `smartDiff.*`.

## Acceptance criteria
- P1: 5 ordered groups with labels + counts; lock file in Boilerplate; docs/boilerplate collapsed; `● N` counts files;
  file dot; card under the right line; Original order restores GitHub order.
- P2: stripe + label mapping; Accept/Dismiss; unanchored block; one toggle hides finding cards and GitHub comments.
- P3: sticky group header; card collapses; empty state before first review; live counter update; i18n-only labels.

## Open questions
- Should a stale smart-diff (detail refreshed from GitHub) trigger an automatic refetch instead of the Original
  fallback?
