---
name: ux-states-a11y
description: UX states and accessibility checklist for DevDigest screens — every UI state a screen or card must define (loading, empty, error, partial / degraded, stale, long content, many items, in-progress action, success), feedback and wording rules, keyboard and focus, screen-reader announcements, WCAG 2.2 AA basics, message keys in client/messages/en/*.json, and the existing @devdigest/ui state components to reuse. Use when you analyse a design or mockup, write or review UI acceptance criteria in a spec, plan or review a client screen, or ask "what states does this need", "is this accessible", "what does the user see when it fails" — even if the user does not say UX or a11y. Not for where client code goes (frontend-architecture) or React patterns (react-best-practices).
---

# UX states and accessibility

A design usually shows the happy path once. A spec and a review must also say what the user sees
in every other state. Walk each screen, card or control through the tables below; each row is
either covered (by an AC, a design frame or an existing component), a non-goal, or a question.

## 1. State matrix (per screen / card / list)

| State | Question to answer | DevDigest default to propose |
|---|---|---|
| Loading (first) | What is shown before data arrives? | `Skeleton` in the shape of the content, not a spinner on a blank page |
| Empty | No data at all — why, and what can the user do? | `EmptyState` with title, one-line reason and one action (`cta`) |
| Error | Request failed — what is said, can the user retry? | `ErrorState` / inline `role="alert"` message with a "Retry" action; facts already loaded stay visible |
| Partial / degraded | Some inputs missing (no intent, no index, LLM failed) | show what exists + a visible "partial" marker and the reason; never silently hide |
| Stale | Data older than the source (new commits on the PR) | show it with the age / SHA and an action to refresh |
| In progress (action) | User started something slow (derive, review, generate) | control disabled + `loading`, progress text announced politely; no double submit |
| Success | How does the user know it worked? | content replaces the empty state; a toast only if nothing visible changes |
| Long content | Very long title, path, body, many lines | truncation rule (where, with full text on hover/expand) |
| Many items | 0 / 1 / many / over the limit | limit with "show more" or pagination; sort order stated |
| Concurrency | Repeated clicks, two tabs, reload mid-operation | idempotent action, state recovered after reload |
| Form backed by a query | What does the form show and allow before its data loaded or when loading failed? | loading state (`Skeleton` / disabled fields) and error state with retry; Save is disabled until the data loaded — a submit must never overwrite values it has not read |
| No permission / not found | Wrong repo id, PR gone, API down | the existing `not-found` / `RepoNotFound` pattern |

## 2. Feedback and wording

- Every user-visible string is a next-intl key in `client/messages/en/<area>.json`; a spec names
  the key or its exact English text, never "an error message".
- Error text says what happened and what to do next; no stack traces, no raw provider errors.
- Same action, same word across pages (e.g. "Regenerate", not "Refresh" on one card and "Redo" on
  another) — check the existing messages file of the area first.
- Numbers carry units (tokens, files, ms); relative times have an absolute tooltip.

## 3. Keyboard and focus

- Every action is reachable and operable with the keyboard (Tab / Shift+Tab, Enter / Space; Esc
  closes `Modal` / `Drawer` and returns focus to the control that opened it).
- Visible focus indicator on every interactive element (WCAG 2.4.7, 2.4.11 focus not obscured).
- Focus moves on purpose only: into an opened dialog, to the first error after a failed submit.
- Command palette / shortcuts (`Kbd`) never replace a visible control.

## 4. Screen readers

- Async status changes use `aria-live="polite"`; errors use `role="alert"` (as `IntentCard` does).
- Icon-only buttons (`IconBtn`) have an accessible name; decorative icons are hidden.
- Charts (`recharts`) and diagrams (`mermaid`) have a text summary or table alternative.
- Severity / status is never colour-only: badge text or icon as well (WCAG 1.4.1).

## 5. WCAG 2.2 AA quick list

Contrast ≥ 4.5:1 text, ≥ 3:1 large text and UI parts · target size ≥ 24×24 px (2.5.8) · labels on
every input (`FormField`) · no information only on hover · respects reduced motion for animations ·
page `<title>` and one `h1` per page · content reflows at 320 px width without losing actions.

## 6. Existing building blocks (`@devdigest/ui`, `client/src/vendor/ui`)

`Skeleton`, `EmptyState` (icon, title, body, cta, onCta, ctaLoading), `ErrorState` (title, body,
onRetry, fullScreen), `Button` (`loading`, `disabled`), `Badge`, `SeverityBadge`, `ProgressBar`,
`PercentProgress`, `Modal`, `Drawer`, `Tabs`, `FormField`, `Kbd`. A spec proposes reusing them;
a new visual pattern is a proposal for the user, not a decided AC.

## 7. Turning it into ACs

Each row above that matters for the feature becomes an EARS AC (see the `sdd-spec` skill):
loading → WHILE, empty / error / partial → IF … THEN, actions → WHEN, plus an Accessibility line in
"Non-functional" for the keyboard / screen-reader requirements that apply to the whole screen.
