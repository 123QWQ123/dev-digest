import type { SkillCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

const fx = fixtureReader(import.meta.url);

// Changing an approved spec. Without the skill a model tends to delete AC-4 and renumber, keep the
// status, and leave no trace; the skill's §4 says exactly how a revision is recorded.
const PROMPT = `Ось затверджена спека DevDigest (specs/2026-11-20-weekly-digest.md). Дві зміни вимог:
1) експорт у CSV більше не потрібен;
2) нова поведінка: якщо за останні 7 днів не було змерджених PR, генерація не викликає LLM і показує повідомлення, що змін немає.

Онови спеку й покажи повний оновлений текст.

\`\`\`md
${fx("spec.md")}
\`\`\``;

export const cases: SkillCase[] = [
  {
    name: "approved spec revision: struck-through AC, next free ID, back to draft, revisions log",
    kind: "quality",
    prompt: PROMPT,
    practices: [
      "keeps the removed CSV criterion as a struck-through AC-4 with a removal note (e.g. '~~AC-4~~ removed in rev 2: ...') instead of deleting it",
      "does not renumber: AC-5 keeps its number and the new behaviour gets a new, never-used ID (AC-6), not AC-4",
      "changes Status from approved back to draft, because the changed spec needs re-approval",
      "adds a '## Revisions' entry describing what changed and why",
      "writes the new criterion in EARS form with an exact observable reaction (e.g. 'IF no PRs were merged in the last 7 days, THEN ... shall ... without calling the LLM') and a verification method",
    ],
    threshold: 0.8,
  },
];
