/**
 * Built-in skills seeded for the Test Quality Reviewer (M2). Each is TEXT ONLY:
 * rendered as `### <name>` + body into the `## Skills / rules` prompt block.
 * The fourth skill of the set, `flaky-test-patterns`, is deliberately NOT seeded:
 * it lives in docs/skill-samples/ and is brought in through the import preview.
 *
 * Descriptions are the skill's interface: directive, "Use when … / Flag …".
 */

export interface SeedSkill {
  name: string;
  description: string;
  type: 'rubric' | 'convention' | 'security' | 'custom';
  body: string;
}

export const TEST_QUALITY_SKILLS: SeedSkill[] = [
  {
    name: 'branch-coverage-gate',
    description:
      'Use on every PR that changes production logic. Flag each new or changed branch that no test in the diff reaches.',
    type: 'rubric',
    body: `# Branch coverage gate

For EVERY function the diff adds or changes:

1. Enumerate its branches from the diff: each \`if\`/\`else\`, \`switch\` case, early
   \`return\`/\`throw\`, \`??\`/\`||\` fallback, \`catch\` block and optional-chaining
   short-circuit.
2. For each branch, find a test in the diff whose input reaches it.
3. A branch with no reaching test is a finding. Cite the production line of the
   branch, name the input that would reach it, and name the test file that
   should cover it.

Severity:
- Uncovered error/guard branch (\`throw\`, validation failure, 4xx/5xx path,
  permission check) → WARNING; CRITICAL when it guards data loss, money or auth.
- Uncovered happy-path variant → WARNING.

A test file that only exercises the happy path of a function with guard
branches is NOT adequate coverage, even if every line of the happy path runs.`,
  },
  {
    name: 'corner-case-checklist',
    description:
      'Use when a changed function takes collections, numbers, strings, dates or optional values. Flag boundary inputs the tests never try.',
    type: 'rubric',
    body: `# Corner-case checklist

For each changed function, check the tests try the boundaries its inputs allow.
Flag a missing case only when the changed code visibly depends on it.

- **Collections**: empty, exactly one element, duplicates, very large.
- **Numbers**: 0, negative, the exact limit/threshold (off-by-one at \`<\` vs
  \`<=\`), NaN, non-integer where an integer is assumed.
- **Strings**: empty, whitespace-only, unicode/emoji, max length.
- **Optional values**: \`null\`, \`undefined\`, missing key vs. explicit null.
- **Dates/time**: timezone boundary, DST, end of month, \`Date.now()\` at the limit.
- **Concurrency/async**: the same call twice in parallel, a rejection mid-way.

Report as WARNING: "<function> handles <boundary> at <file:line> but no test
passes <concrete input>". Do not list boundaries the code does not depend on.`,
  },
  {
    name: 'mock-discipline',
    description:
      'Use when tests in the diff use vi.mock, spies or stubs. Flag mocks of the unit under test and assertions that only check a mock.',
    type: 'convention',
    body: `# Mock discipline (house convention)

- Mock only the outside world: network, LLM providers, GitHub, the clock,
  randomness. In this repo use \`src/adapters/mocks.ts\` doubles.
- NEVER mock the module under test or its own helpers. A test that does is a
  CRITICAL finding: it cannot fail when the real code regresses.
- DB-backed behaviour gets a real Postgres integration test (\`*.it.test.ts\`),
  not a mocked repository, when the change is in a query or a transaction.
- An assertion like \`expect(mock).toHaveBeenCalled()\` with no assertion on the
  observable result is a WARNING: it pins implementation, not behaviour.
- \`vi.mock\` paths must match the component's import specifier exactly, or the
  mock silently doesn't apply.`,
  },
];

/**
 * Built-in skills seeded for the API Contract Reviewer (M2). Each one pairs its
 * rule with a ❌ bad / ✅ good example, because a contract rule without a
 * concrete shape ("don't break clients") gives the model nothing to match.
 * The control experiment (server/docs/skills-control-experiment.md, part B)
 * runs the agent with and without them on the same contract change.
 */
export const API_CONTRACT_SKILLS: SeedSkill[] = [
  {
    name: 'breaking-change',
    description:
      'Use on every PR that touches a route, a request/response schema or a shared contract. Flag each change an existing client would fail on.',
    type: 'rubric',
    body: `# Breaking-change detector

A change is BREAKING when a client built against the old contract fails or
misbehaves against the new one. For every route, zod schema or shared contract
the diff touches, check each item:

| Change | Breaking? |
|---|---|
| Field removed or renamed in a response | YES |
| Field type narrowed/changed (\`number\` → \`string\`, object → array) | YES |
| Response field made nullable/optional (clients read it unguarded) | YES |
| New REQUIRED request field, or optional → required | YES |
| Request validation tightened (shorter max, new enum restriction) | YES |
| Enum value removed from a response OR request | YES |
| Enum value ADDED to a response (exhaustive \`switch\` on the client) | YES, unless documented as open |
| Route path/method renamed, status code changed (200 → 201, 404 → 204) | YES |
| Default value changed (page size 50 → 20, sort order) | YES — silent behaviour change |
| New optional request field, new response field, new route | no |

❌ Bad — renames a field in place; every caller reading \`total_usd\` now gets \`undefined\`:
\`\`\`ts
export const RunCost = z.object({
-  total_usd: z.number(),
+  totalUsd: z.number(),
});
\`\`\`

✅ Good — additive: the new field ships next to the old one, the old one is
marked deprecated (see \`deprecation-policy\`) and removed in the next major:
\`\`\`ts
export const RunCost = z.object({
  /** @deprecated since 2.4.0, removed in 3.0.0 — use totalUsd */
  total_usd: z.number(),
  totalUsd: z.number(),
});
\`\`\`

Severity: a breaking change with no version bump and no deprecation path →
CRITICAL. A breaking change that IS versioned (\`/v2\`, major bump) → no finding.
Cite the exact schema/route line that changed and name the field.`,
  },
  {
    name: 'response-schema',
    description:
      'Use when a PR adds or changes a Fastify route or what a handler returns. Flag routes without a response schema and handlers whose return value drifts from it.',
    type: 'convention',
    body: `# Response schema discipline (house convention)

Every route declares its response in \`schema.response\` with a zod schema from
\`@devdigest/shared\` (\`server/src/vendor/shared/contracts\`). The schema is the
contract: Fastify serializes through it, so undeclared fields are stripped and a
wrong type fails loudly instead of reaching the client.

Check, for each added or changed route:
1. \`schema.response\` exists for every success code the handler returns
   (\`200\`, \`201\`, \`202\`, \`204\`). Missing → WARNING; CRITICAL when the handler
   returns a DB row as-is (it may leak internal columns: \`workspace_id\`,
   secrets, tokens).
2. The handler's return value matches the schema. A field added in the handler
   but not in the schema is silently dropped — the feature "doesn't work" in
   the client. A field added to the schema but not returned fails serialization.
3. The schema is the SHARED contract, not an inline object duplicated in the
   route: the client imports its types from the same file.
4. Errors go through \`AppError\` subclasses so their body is the shared
   \`{ error, message }\` shape, not an ad-hoc \`reply.send({ msg })\`.

❌ Bad — no response schema, raw row returned (leaks \`workspaceId\`, \`createdBy\` and every future column):
\`\`\`ts
app.get('/agents/:id', async (req) => {
  return db.select().from(agents).where(eq(agents.id, req.params.id));
});
\`\`\`

✅ Good — the shared contract is the response, the row is mapped explicitly:
\`\`\`ts
app.get('/agents/:id', {
  schema: { params: IdParams, response: { 200: Agent } },
}, async (req) => toAgentDto(await service.get(req.params.id)));
\`\`\``,
  },
  {
    name: 'semver-discipline',
    description:
      'Use when a PR changes a published contract, package version, OpenAPI spec or changelog. Flag version bumps that do not match the kind of change.',
    type: 'rubric',
    body: `# Semver discipline

The version a change ships under must say what kind of change it is:

- **MAJOR** — any breaking change (see \`breaking-change\`), including removing a
  field that was deprecated earlier.
- **MINOR** — backwards-compatible additions: new optional field, new route,
  new enum value in a REQUEST, a field deprecated (not removed).
- **PATCH** — no contract change at all: bug fixes, docs, performance.

Check:
1. A breaking change released as MINOR or PATCH → CRITICAL. Name the change and
   the version it should have been.
2. An additive change released as PATCH → WARNING (clients pinning \`~x.y\` won't
   get the field, consumers can't tell from the number that something appeared).
3. A contract change with NO version bump where the package/spec carries a
   version (\`package.json\`, \`info.version\` in OpenAPI, a \`/vN\` route prefix) → WARNING.
4. The CHANGELOG entry (if the repo keeps one) lists the change under the
   matching heading (\`Breaking\` / \`Added\` / \`Fixed\`).

❌ Bad — removes a response field and calls it a patch:
\`\`\`diff
- "version": "2.4.1",
+ "version": "2.4.2",
  ## 2.4.2
- - Fixed: cost rounding
+ - Fixed: removed legacy \`total_usd\` from RunCost
\`\`\`

✅ Good — the removal goes out as a major, under a Breaking heading:
\`\`\`diff
- "version": "2.4.1",
+ "version": "3.0.0",
  ## 3.0.0
+ ### Breaking
+ - \`RunCost.total_usd\` removed (deprecated since 2.4.0) — use \`totalUsd\`
\`\`\``,
  },
  {
    name: 'deprecation-policy',
    description:
      'Use when a PR removes or replaces a field, parameter, route or enum value of a public contract. Flag removals that skip the deprecation window.',
    type: 'convention',
    body: `# Deprecation policy (house convention)

Nothing public is removed in the same release that replaces it. The path is:

1. **Announce** — mark the old element \`@deprecated\` in the zod schema/TS type
   with the version it was deprecated in, its replacement and the planned
   removal version: \`/** @deprecated since 2.4.0, removed in 3.0.0 — use X */\`.
   For a route, also send a \`Deprecation: true\` header and a \`Sunset\` date.
2. **Keep it working** — the deprecated field is still populated (from the new
   source) for at least ONE minor release; the deprecated route still answers.
3. **Remove** — only in the next MAJOR, listed under \`Breaking\` in the changelog.

Check:
- A field/route/enum value removed with no prior \`@deprecated\` marker in the
  base code → CRITICAL (a removal without the window).
- A \`@deprecated\` marker without a replacement or removal version → WARNING
  (clients can't plan the migration).
- A deprecated field that is no longer populated ("left in the schema, returns
  null now") → CRITICAL: it breaks clients exactly like a removal, silently.

❌ Bad — the route disappears; old clients get 404 overnight:
\`\`\`ts
- app.get('/pulls/:id/cost', costRoute);
+ app.get('/pulls/:id/stats', statsRoute); // cost moved in here
\`\`\`

✅ Good — the old route keeps answering, announces its sunset, and serves the
same data from the new source until 3.0.0:
\`\`\`ts
app.get('/pulls/:id/stats', statsRoute);
/** @deprecated since 2.5.0, removed in 3.0.0 — use GET /pulls/:id/stats */
app.get('/pulls/:id/cost', async (req, reply) => {
  reply.header('Deprecation', 'true').header('Sunset', 'Sat, 01 May 2027 00:00:00 GMT');
  return (await stats(req.params.id)).cost;
});
\`\`\``,
  },
];
