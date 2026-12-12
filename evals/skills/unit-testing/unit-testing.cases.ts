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
    ],
    // All four are required by the case author, so one miss fails the case.
    threshold: 1,
  },
];
