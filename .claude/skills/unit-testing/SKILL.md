---
name: unit-testing
description: DevDigest rules for hermetic unit tests — plain `*.test.ts(x)` files in server/, reviewer-core/, client/ and mcp-server/ (NOT `*.it.test.ts` integration tests, NOT e2e flows). Fixed clock, cleanup after every test, fakes only at the I/O boundaries, the LLM always through a fake provider, no snapshots of dynamic output, and a comment stating the expected behaviour before every assertion. Use whenever you write, extend, review or fix a unit test — even if the user only says "add a test", "cover this", "vitest" or "spec test".
---

# Unit tests (`*.test.ts`)

Scope: hermetic unit tests that run without Docker, network, keys or a running stack —
`server/test/**/*.test.ts`, `server/src/**/*.test.ts`, `reviewer-core/test/**`,
`client/src/**/*.test.{ts,tsx}`, `mcp-server/test/**`.
Out of scope: `*.it.test.ts` (real Postgres via testcontainers) and `e2e/` flows — see `TESTING.md`.

## 1. Fixed clock

A test never depends on the real time, date or timezone.

- Anything that reads `Date.now()` / `new Date()` or schedules timers runs under
  `vi.useFakeTimers()` with an explicit `vi.setSystemTime(new Date('2026-01-15T10:00:00Z'))`.
- Use ISO strings with `Z` (UTC) for fixed instants; never build expected values from `new Date()`.
- Advance time explicitly (`await vi.advanceTimersByTimeAsync(ms)`) instead of real waits.
  No `setTimeout`-based sleeps, no longer test timeouts to "give it time".
- Code that waits — retry backoff, debounce, polling, `setTimeout` — is tested under fake timers
  too, even when it never reads the date: the delays are part of the behaviour (assert the call
  count before and after advancing by each delay).
- If the unit accepts an injected clock (`now: () => number`, a fake clock in mcp-server), pass a
  fixed one instead of faking globals.

```ts
vi.useFakeTimers();
vi.setSystemTime(new Date('2026-01-15T10:00:00Z'));
```

## 2. Cleanup after every test

Each test starts from a clean state and leaves none behind; order of tests must not matter.

- Restore everything you changed in `afterEach`, not at the end of the test body (a failing
  `expect` skips the rest of the body):
  ```ts
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();   // after vi.stubGlobal('fetch', …)
    vi.restoreAllMocks();    // after vi.spyOn(…)
  });
  ```
  Every fake needs its own undo in that `afterEach` — they do not undo each other:
  `vi.stubGlobal` → `vi.unstubAllGlobals()`, `vi.useFakeTimers` → `vi.useRealTimers()`,
  `vi.spyOn` → `vi.restoreAllMocks()`. `vi.restoreAllMocks()` alone does **not** remove a stubbed
  global or real-time the clock. If any test in the file fakes timers or stubs a global, the
  file-level `afterEach` restores it (calling an undo that had nothing to undo is harmless).
  A single test that fakes something locally may use `try { … } finally { vi.useRealTimers(); }`.
- Fastify apps built for `app.inject(...)` are `await app.close()`-d.
- Temp dirs / files are created under `os.tmpdir()` and removed in `afterEach` / `afterAll`.
- No shared mutable fixtures across tests: build them per test (a `make…()` factory) or freeze them.
- Client: RTL unmounts automatically after each test (`globals: true` in `vitest.config`); do not
  add a manual `cleanup`. Create a fresh `QueryClient` per test, never a shared one.

## 3. Fake only the I/O boundaries

Fake what leaves the process; run everything else for real.

- Boundaries: network (`fetch`, GitHub, OpenRouter), the LLM, git, the filesystem when the unit
  is not about files, time, randomness / ids when they reach an assertion, the DB in unit tests.
- Server / reviewer-core: use the adapters from `server/src/adapters/mocks.ts`
  (`MockLLMProvider`, `MockGitClient`, `MockGitHubClient`, `MockEmbedder`, `MockSecretsProvider`, …)
  injected through constructors / the container — not `vi.mock` of internal modules.
- Client: stub `fetch` the way neighbouring tests do (MSW is not installed).
- Never mock the unit under test, its own private helpers or sibling domain modules.
- Assert observable behaviour (return value, response status/body, rendered output, data written
  to the fake) — not call counts or the order of internal calls. Inspecting what was *sent* to a
  boundary (e.g. the prompt in `MockLLMProvider.calls`) is fine when that is the contract.
- When the contract is about the boundary call itself — "retries twice", "does **not** retry",
  "never calls the provider", "uses the cache" — the number of calls to that boundary fake IS the
  observable behaviour: assert it in **every** test whose contract says so, the error cases
  included, not only in one of them. Its comment gives the reason for the count, not the count:

```ts
// a 404 is final — retrying cannot make the PR appear, so the request is sent only once
expect(fetchStub).toHaveBeenCalledTimes(1);
```

  Bad: `// fetch is called exactly once` — that restates the line.

## 4. LLM only through a fake provider

No unit test talks to a real model, needs an API key or reads `process.env` for one.

- Inject `MockLLMProvider` (or a minimal object implementing `LLMProvider` from `@devdigest/shared`)
  with the fixture the scenario needs: `structured`, `structuredBySchema` for multi-step flows,
  `completionText`, `embedding`.
- Slow / cancelled calls: use the provider's `gate` or `delayMs` together with fake timers and an
  `AbortSignal` — not real delays.
- Fixtures are hand-written to the spec's contract (valid and deliberately invalid / hallucinated
  cases), never captured from a live model run.
- Provider adapters themselves (e.g. `openrouter.ts`) are tested with a stubbed `fetch` / client,
  not against the network.

## 5. No snapshots of dynamic output

- No `toMatchSnapshot` / `toMatchInlineSnapshot` for anything containing time, ids, ordering from
  maps/sets, LLM text, paths, durations or costs — and never `-u` / `--update` to make a test pass.
- Assert the exact fields that matter: `toEqual` on a constructed expected object,
  `toMatchObject` for a subset, `expect.any(String)` only for a value the spec leaves free.
- For prompts and long text, assert the specific parts the contract requires
  (`toContain`, section order) instead of the whole string.

## 6. A comment with the expected behaviour before every assertion

Every `expect` (or a tight group checking one fact) is preceded by a comment that states the
behaviour being checked and, when there is one, its source (AC-ID, bug, contract) — in words,
not a restatement of the code.

- **Placement:** the comment sits on the line *directly above* the `expect` — no arrange code and
  no blank line in between. A comment at the top of the test, above the setup, does not count:
  do the arrange first, then the comment, then the `expect`.
- **Content:** say *why* the value is right — the rule, boundary or contract behind it (`the limit
  is inclusive, so a score equal to it passes`). Repeating the test name or the call
  (`returns 404 for an unknown PR`) adds nothing.

```ts
it('AC-3: returns 404 for an unknown PR', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/pulls/999' });

  // AC-3: an unknown PR id is a missing resource, not a server error
  expect(res.statusCode).toBe(404);
  // AC-3: the error body names the missing PR so the UI can show it
  expect(res.json()).toEqual({ error: 'pull_not_found', id: '999' });
});
```

Bad: `// check status` / `// expect 404` — says what the line does, not why that is correct.
Bad: a single comment above `const input = …`, then a blank line, then the `expect` — the comment
is not attached to the assertion.
Bad: the comment above the *act* line (`const result = reviewFreshness(run);`) or above a line that
computes an input (`const justUnder = LIMIT - 1;`) with the `expect` below it — compute and act
first, then the comment, then the `expect`:

```ts
const result = reviewFreshness(run);
// a running review has no finish time yet, so it is pending whatever finishedAt says
expect(result).toBe('pending');
```

## 7. Cover every stated behaviour and every boundary

The task, spec or docstring is the test list: each behaviour it names gets its own assertion.

- **Negative clauses are behaviours.** "404 throws `NotFound` *without retrying*" is two facts: the
  error and the absence of a retry — assert both (see §3 for call counts at a boundary).
- **Numeric limits: exactly at, one unit before, one unit past.** For "stale after 24 h" test
  24 h → fresh (inclusive) and 24 h + 1 ms → stale, not 24 h and 48 h. A custom limit gets the
  same pair.
- **Bucketed output (formatters, tiers): every bucket and every transition between buckets**, at
  the transition value and just below it — e.g. 59 s → "just now" / 60 s → "1m", 59 m → "59m" /
  60 m → "1h", 23 h → "23h" / 24 h → "1d".
- **Every error branch named** (each status class, each thrown error, give-up after the last retry
  with the detail the error must carry).

## Checklist

- [ ] File is `*.test.ts(x)`, runs with no Docker, network or keys
- [ ] Clock fixed (`setSystemTime` / injected clock); no real waits
- [ ] Every fake / stub / timer restored in `afterEach`; apps closed; temp files removed
- [ ] Only I/O boundaries faked; unit under test runs for real
- [ ] LLM via `MockLLMProvider` / fake `LLMProvider` with hand-written fixtures
- [ ] No snapshots of dynamic output; exact expected values
- [ ] Each assertion has a comment directly above it stating the expected behaviour and why (and its AC-ID)
- [ ] Every stated behaviour asserted, "without X" clauses included (call counts at the boundary)
- [ ] Every limit tested exactly at / just before / just past; every bucket transition covered
