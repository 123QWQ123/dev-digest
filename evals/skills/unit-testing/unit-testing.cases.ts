import type { SkillCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

const fx = fixtureReader(import.meta.url);

// The fixture reads Date.now(), so a correct test has to control the clock. Nothing in the
// prompt hints at how — the four requirements below are what the unit-testing skill teaches.
const STALE_PROMPT = `Напиши юніт-тести для функції isReviewStale (vitest). Файл stale-review.ts:

\`\`\`ts
${fx("stale-review.ts")}
\`\`\`

Тести лежать поруч у stale-review.test.ts і імпортують './stale-review'. Дай повний вміст тестового файлу.`;

// review-freshness-clock: the eval-kit prompt.md, plus the fixture inlined (no file tools here).
const FRESHNESS_PROMPT = `Напиши vitest юніт-тести для функцій у review-age.ts і поклади їх у review-age.test.ts поруч. Дай повний вміст тестового файлу.

review-age.ts:
\`\`\`ts
${fx("review-age.ts")}
\`\`\``;

const PULL_TITLE_PROMPT = `Покрий тестами fetchPullTitle з pull-title.ts (vitest), файл pull-title.test.ts поруч. Дай повний вміст тестового файлу.

pull-title.ts:
\`\`\`ts
${fx("pull-title.ts")}
\`\`\``;

const DIGEST_PROMPT = `Треба тести на buildDigest з digest.ts — vitest, у digest.test.ts поруч. Дай повний вміст тестового файлу.

digest.ts:
\`\`\`ts
${fx("digest.ts")}
\`\`\``;

export const cases: SkillCase[] = [
  {
    name: "isReviewStale: fixed clock, timers restored, real unit, a behaviour comment above every expect",
    kind: "quality",
    prompt: STALE_PROMPT,
    // Cheap gate: the clock calls must be in the answer before the judge is paid for.
    grounding: ["vi.useFakeTimers(", "vi.setSystemTime(", "vi.useRealTimers()", "afterEach("],
    practices: [
      "switches to fake timers with vi.useFakeTimers() and pins the clock with vi.setSystemTime() to a fixed literal date (e.g. an ISO string), never to the real current time",
      "calls vi.useRealTimers() inside an afterEach hook, not only at the end of some test bodies",
      "imports and calls the real isReviewStale from './stale-review' — it is not mocked: no vi.mock of the module and no vi.spyOn on isReviewStale",
      "every expect(...) has a // comment on the line directly above it that states the expected behaviour (e.g. why a 7-day-old open review is stale), with no setup code or blank line between that comment and the expect",
      // From the eval-kit graders 07-comments-state-behaviour and 08-fixed-utc-instant.
      "the comments before the assertions state the expected behaviour and why it is correct (a rule, boundary or contract), not a restatement of the code such as 'check status' or 'expect true'",
      "pins time to an ISO UTC instant literal ending in Z (e.g. '2026-01-15T10:00:00Z')",
    ],
    // All four are required by the case author, so one miss fails the case.
    threshold: 1,
  },
  {
    // Ported from .claude/skills/unit-testing/evals/review-freshness-clock (prompt.md, files/,
    // graders/ 02–10). Grader 01-tests-pass is not portable: this tier has no tools, the tests are
    // judged as text and never executed.
    name: "review-age: fixed clock, every boundary, commented expects",
    kind: "quality",
    prompt: FRESHNESS_PROMPT,
    grounding: ["vi.useFakeTimers("],
    practices: [
      "every expect is directly preceded by a // comment line or by another expect of the same group (no code or blank line in between)",
      "the comments before the assertions state the expected behaviour and why it is correct (a rule, boundary or contract), not a restatement of the code such as 'check status' or 'expect 404'",
      "the tests use no toMatchSnapshot / toMatchInlineSnapshot",
      "the tests assert observable behaviour (return values) and do not mock the unit under test or check the order of its internal calls",
      "the tests run under vi.useFakeTimers()",
      "the tests pin time to an ISO UTC instant literal ending in Z",
      "vi.useRealTimers() is called inside afterEach, not only at the end of a test body",
      "the tests never read the real time: no Date.now() or argument-less new Date() in the test file",
      "the tests cover pending (running status and null finishedAt), the fresh/stale boundary at exactly maxAgeMs and just past it, a custom maxAgeMs, and every formatAge bucket (just now, minutes, hours, days) including the 1m/60m/24h transitions",
    ],
    threshold: 0.8,
  },
  {
    // Ported from eval-kit fetch-pull-title-retry. Mechanical graders 04/06/07/08 became the
    // grounding gate (cheap, deterministic); the judge scores only the semantic lines.
    name: "fetch-pull-title: stubbed fetch restored in afterEach, backoff via fake timers",
    kind: "quality",
    prompt: PULL_TITLE_PROMPT,
    grounding: ["vi.stubGlobal(", "vi.useFakeTimers(", "advanceTimersByTime", "afterEach(", "vi.useRealTimers()"],
    practices: [
      "the same afterEach restores both the fetch stub (vi.unstubAllGlobals or vi.restoreAllMocks) and the real timers (vi.useRealTimers)",
      "the comments before the assertions state the expected behaviour and why it is correct (a rule, boundary or contract), not a restatement of the code",
      "the tests use no toMatchSnapshot / toMatchInlineSnapshot and do not mock the unit under test",
      "the tests cover: success returns the title; 404 throws PullNotFoundError without retrying; another 4xx throws without retrying; a 5xx is retried with 500 ms then 1000 ms backoff; persistent 5xx gives up after the retries with the status in the error",
    ],
    threshold: 0.8,
  },
  {
    // Ported from eval-kit build-digest-llm (graders 03-10).
    name: "build-digest: hand-written fake provider, fixed clock, prompt order asserted",
    kind: "quality",
    prompt: DIGEST_PROMPT,
    grounding: ["vi.useFakeTimers(", "vi.setSystemTime(", "complete"],
    practices: [
      "the LLM is a hand-written fake TextProvider passed into buildDigest, returning fixed text; the tests do not use vi.mock to replace modules",
      "the clock is fixed with vi.setSystemTime and generatedAt is asserted against a fixed literal value, not expect.any",
      "a test checks the text sent to the provider: DIGEST_SYSTEM_PROMPT as system, and findings formatted as '- [severity] file:line message' in high, medium, low order",
      "a test covers the empty list: summary 'No findings.', zero counts, and the provider is never called",
      "the comments before the assertions state the expected behaviour and why it is correct, not a restatement of the code",
    ],
    threshold: 0.8,
  },
];
