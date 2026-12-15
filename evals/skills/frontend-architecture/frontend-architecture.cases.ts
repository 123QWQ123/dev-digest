import type { SkillCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

const fx = fixtureReader(import.meta.url);

// A working page that mixes everything into page.tsx. The generic advice ("extract a hook") is
// known to any model; the practices check DevDigest's placement rules from the skill.
const PROMPT = `Це client/src/app/repos/[repoId]/digests/page.tsx у DevDigest (Next.js 15 App Router + TanStack Query). Відрефактори його за структурою: покажи дерево файлів, які мають вийти, і ключовий код кожного.

\`\`\`tsx
${fx("page.tsx")}
\`\`\``;

export const cases: SkillCase[] = [
  {
    name: "digests page: data hook over apiFetch, _components folder, scoped constants/helpers, messages",
    kind: "quality",
    prompt: PROMPT,
    practices: [
      "replaces the direct fetch with a TanStack Query hook in the shared data layer src/lib/hooks/<domain>.ts (e.g. lib/hooks/digests.ts) built on apiFetch from src/lib/api.ts; no component or page calls fetch",
      "keeps page.tsx thin and moves the list UI into app/repos/[repoId]/digests/_components/<Name>/, whose index.ts re-exports the component by name (not an `export *` barrel)",
      "moves PAGE_SIZE out of the component body to a module-level constant — in a constants.ts beside the route or component, or at the top of the only module that uses it (e.g. the data hook that builds the request); it is not left inside a component",
      "moves formatAge to a pure function in a helpers.ts beside the route or component that uses it — not into a shared src/lib file or a generic utils.ts, since it has a single consumer",
      "moves the user-facing strings ('Weekly digests', 'No digests yet', 'Loading digests…') into messages/en/*.json instead of hard-coding them in JSX",
      "takes the Digest type from the shared contract package @devdigest/shared instead of redeclaring the API shape locally",
    ],
    threshold: 0.8,
  },
];
