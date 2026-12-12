import type { SkillCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

const fx = fixtureReader(import.meta.url);

// A new server module written the "obvious" way. Any model says "move the query to a repository";
// what only the skill knows is DevDigest's module anatomy: compose.ts, no container.db outside
// infra, narrow deps instead of the whole Container, mapped contracts instead of raw rows.
const PROMPT = `Ось новий модуль server/src/modules/digests у DevDigest (Fastify 5 + Drizzle). Зроби ревʼю його структури: що не так і куди що має переїхати. Назви файли модуля, які мають бути в результаті.

server/src/modules/digests/routes.ts:
\`\`\`ts
${fx("routes.ts")}
\`\`\`

server/src/modules/digests/service.ts:
\`\`\`ts
${fx("service.ts")}
\`\`\``;

export const cases: SkillCase[] = [
  {
    name: "digests module: repository, compose.ts wiring, narrow deps, mapped contract",
    kind: "quality",
    prompt: PROMPT,
    practices: [
      "flags the container.db query inside routes.ts and moves it into the module's repository (repository.ts), reached from the route only through a service method",
      "says the service is built in the module's compose.ts (e.g. createDigestsService(container)) — the file that instantiates the repository — and routes.ts gets the service from there instead of calling new DigestsService(container)",
      "flags that DigestsService takes the whole Container (service locator) and replaces it with explicit narrow dependencies (constructor params, a Pick<Container, ...> or a DigestsDeps type)",
      "flags returning the raw Drizzle row (insert ... returning() / select()) to the HTTP response and says to map it to a contract type (e.g. from @devdigest/shared) in the repository or helpers",
    ],
    threshold: 0.75,
  },
];
