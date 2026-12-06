# Development Plan: Blast Radius — карта впливу PR (блок на Overview + `get_blast_radius` у devdigest-mcp)

- Status: DONE               <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 1
- Date: 2026-12-07
- Author: planner agent (main session saved verbatim)
- Modules: server | client | mcp-server | shared (server canonical → client copy) | docs/config (main session)

> **Крок 0 після схвалення (main session):**
> 1. `git switch feat/m4-mcp && git switch -c feat/blast-radius`.
> 2. Зберегти цей план дослівно в `docs/plans/2026-12-07-blast-radius.md`.
> 3. Далі конвеєр: `implementer` → (`architecture-reviewer` ∥ `plan-verifier`). Опис PR (M4 + Blast Radius в одному PR) має називати, який субагент що зробив.

## Звірка плану з умовою завдання (main session, 2026-12-07)

Перевірено в коді та в локальній БД (лише читання). ✅ — твердження planner-а підтвердилось; ⚠ — виправлення до плану.

**Підтверджено**
- ✅ `tryPersistentBlast` обрізає callers **глобально** (`callers.slice(0, MAX_CALLERS_PER_SYMBOL)`, `service.ts:389`), а не по 20 на символ, як стверджує умова. `partial` при цьому віддається з `degraded:false`. Отже T2 потрібен, щоб P2 «ліміт 20 на символ» і «degraded доходить до UI» були правдою. В описі PR це треба пояснити ментору.
- ✅ Fallback фасаду читає клон і викликає `codeIndex`, тобто парсить заново (`service.ts:223-306`). `fallback:false` потрібен для P2.
- ✅ `BFS_DEPTH` використовується лише в `getCriticalPaths` (`service.ts:689`); blast бере тільки прямих викликачів (див. питання 5).
- ✅ Індекс `123QWQ123/dev-digest` має статус `full` (320 файлів, `indexerVersion 2`).
- ✅ `getContext` (`server/src/modules/_shared/context.ts`) має резолвених викликачів у 12 route-файлах (`decl_file` = context.ts). `file_facts` цих файлів містять реальні ендпоінти: `GET /agents`, `GET /pulls/:id`, `GET /repos`, … Тож P1 «≥2 callers + ≥1 endpoint» виконується з запасом.
- ✅ Хелпер з умови `reviews/helpers.ts#taskLine` має лише 2 викликачі, і один з них — тест. `getContext` — кращий демо-хелпер.

**Виправлення до плану**
- ⚠ **F1. MCP має віддавати ту саму карту (P1).** T10 обрізав відповідь до ≤15 груп × ≤10 callers. На демо-PR `getContext` (12 callers) MCP показав би 10, а UI — 12, і крок 6 відео не збігся б. Виправлено в T10: інструмент віддає дані маршруту без перерахунку і без власних капів, нижчих за серверні (callers ≤ `MAX_CALLERS_PER_SYMBOL`, тобто як в UI). Запобіжник лишається лише на кількість груп (≤50) і загальний бюджет < 36 000 символів, з `truncated` і `next_step`. Тест перевіряє, що на фікстурі демо-розміру MCP == відповідь маршруту.
- ⚠ **F2. Індекс застарів.** `lastIndexedSha = 92268dc` (2026-11-19), а `origin/main` уже `ccab19f` (2026-11-29). Рядки викликачів у карті й у поточному коді можуть розходитися, а крок 3 відео («відкрити викликача в коді») цього не терпить. У §11 додано: перед демо натиснути Resync і дочекатися `lastIndexedSha` = голова `main`, потім повторно перевірити кандидатів.
- ⚠ **F3. Неправильний файл для стану «немає викликачів».** `server/scripts/skills-experiment.ts` **не має символів в індексі**, тож UI показав би «no symbols», а не «no callers» (P1). Замість нього: `e2e/run.ts` (4 символи, 0 резолвених викликачів). Після Resync перевірити це повторно.
- ⚠ **F4. Справжніх кронів у репо немає.** `file_facts.crons` непорожні лише у `server/src/adapters/codeindex/extract.ts` і `server/test/extract.test.ts`, і це хибні спрацьовування на рядках-прикладах. На демо буде «0 cron/jobs». Окреме відображення кронів (P3) доводиться RTL/unit-тестами з фікстурою; у відео й описі PR це згадується одним реченням.
- ⚠ **F5. Стан неповного індексу на демо.** Основний варіант — одне `UPDATE repo_index_state SET status='partial'` для `b84b2b8b…`. Він оборотний: кнопка Resync сама відновлює `full`, що водночас показує P3. Безпечна альтернатива без правок БД: репо `acme/payments-api` уже має `degraded / no_data`. Проте його PR можуть не відкритися без GitHub, тож альтернатива лише запасна.
- ⚠ **F6. Порядок здачі.** Тест-PR (b) і (c) пушаться у форк `123QWQ123/dev-digest`; це зовнішні дії, і їх робить користувач. Перед `gh pr create` фінального PR користувач запускає `/pr-self-review`. Злиття в main — лише за явним рішенням користувача.

## Питання до узгодження (план уже написано під default; ExitPlanMode = згода з усіма)

1. **Як передати `degraded`/`reason`/stats на клієнт.** Default: новий `BlastRadiusReport = BlastRadius.extend({...})` з обовʼязковими мета-полями. Сам `BlastRadius` і `PrBrief` не змінюються (§8 D1).
2. **Посилання file:line — на який sha.** Default: `indexed_sha` (`repo_index_state.last_indexed_sha`), бо номери рядків беруться саме з нього. Якщо його немає — `pr.head_sha`. Рядки викликачів беруться з індексу дефолтної гілки, а не з голови PR (§8 D3).
3. **Prior PRs.** Default: один GraphQL-запит до GitHub на PR: `history(path:)` + `associatedPullRequests` для ≤20 змінених файлів, кеш у памʼяті на 10 хв. Нової залежності немає, бо `octokit.graphql` уже є (§8 D5).
4. **Resync при partial.** Зараз `resyncRepo` після partial завжди лишає `partial` (`incremental.ts:248`), тож кнопка нічого б не лагодила. Default: якщо статус ≠ `full`, resync запускає **повний** реіндекс (T2).
5. **Транзитивні викликачі (BFS_DEPTH=2). ВИРІШЕНО користувачем:** глибина 1, чесно. Відповідь містить `limits.depth = 1` поруч із `max_callers_per_symbol` (обидва беруться з коду, а не захардкоджені в UI). Спеки та опис PR пояснюють, що фасад для blast BFS не виконує, а `BFS_DEPTH` використовує лише `getCriticalPaths`.
6. **Тест-PR для демо.** Default: зміна `getContext` у `server/src/modules/_shared/context.ts` (≈12 route-файлів-викликачів з однорядковими `app.get('…')`). Для стану «немає викликачів» — PR зі зміною `e2e/run.ts` (F3; §11).
7. **Дозвіл змінити «do not touch» місця mcp-server:** allowlist (+`GET /pulls/:id/blast`, 9 маршрутів) і опис `get_blast_radius`.

## 1. Goal & done criteria

Рецензент відкриває PR → вкладка Overview → блок **Blast radius**. Там видно, які символи оголошено в змінених файлах, хто їх викликає (file:line, клік відкриває рядок на GitHub) і які HTTP-ендпоінти та cron/jobs від них залежать. Джерело даних — **готовий індекс repo-intel**: без LLM, без повторного парсингу AST чи графа імпортів. Ту саму карту повертає `get_blast_radius` у devdigest-mcp.

**P1 (блокують здачу)**
- [ ] Блок «Blast radius» на Overview (дві колонки: Intent | Blast).
- [ ] Рядок підсумків: symbols · callers · endpoints · crons.
- [ ] Під кожним зміненим символом — викликачі `file:line`, під ними ендпоінти.
- [ ] На тест-PR зі зміною спільного хелпера видно ≥2 реальних викликачі та ≥1 HTTP-ендпоінт.
- [ ] Клік на file:line відкриває саме цей рядок на GitHub (`githubBlobUrl(full_name, indexed_sha, file, line)`).
- [ ] Якщо викликачів немає — зрозумілий текст (`blast.noDownstream`). Якщо індекс partial/degraded — окремий бейдж із причиною.
- [ ] `get_blast_radius` повертає ту саму карту, що й UI (той самий маршрут `GET /pulls/:id/blast`).
- [ ] Відкритий PR з описом і демо-відео 1–3 хв за чеклістом §11.

**P2**
- [ ] Лог читання готового індексу. Facade викликається з `{ fallback: false }`, тож `codeIndex`/ripgrep/читання клону неможливі (покрито тестом).
- [ ] Маршрут валідується контрактом: `response: { 200: BlastRadiusReport }`; тест перевіряє `BlastRadius.parse(report)`.
- [ ] Unit-тест мапінгу: пласкі callers → згруповані downstream.
- [ ] Без LLM у main path: модуль `blast` не має `llm` у deps.
- [ ] Файл оголошення символу не потрапляє в його callers (покрито тестом).
- [ ] Ліміти беруться з `repo-intel/constants.ts` і приходять у відповіді (`limits.max_callers_per_symbol`); у компоненті не захардкожені.
- [ ] `degraded`+`reason` доходять до UI.
- [ ] `get_blast_radius` за правилами лаби: опис «коли викликати», пласкі аргументи, стислий вивід, корисна помилка для невідомого PR, `readOnlyHint: true`.
- [ ] Опис PR вказує, який субагент що зробив.

**P3 (усі включено за рішенням користувача)**
- [ ] Дерево, що згортається (`aria-expanded`).
- [ ] Graph view і перемикач Tree|Graph (`view.tree`/`view.graph`).
- [ ] Блок «Prior PRs touching these files» (`PrHistory`).
- [ ] Cron окремо від HTTP-ендпоінтів (amber+clock проти blue+globe).
- [ ] Сортування за rank.
- [ ] Кнопка Resync біля бейджа partial → `POST /repos/:id/resync`.
- [ ] Усі рядки UI — у `client/messages/en/blast.json`.

## 2. Scope

**In:**
- серверний модуль `blast/` (2 маршрути) і точкові виправлення фасаду repo-intel (T2);
- контракти в `brief.ts` і новий метод порту GitHub;
- метод Octokit GraphQL і його мок;
- клієнт: hooks, картка, граф, Prior PRs, i18n;
- справжній `get_blast_radius` у mcp-server;
- специфікації, документація, демо.

**Out:**
- зміни індексатора й екстракторів (`extractEndpoints` бачить лише однорядкові маршрути — R3);
- транзитивні викликачі (depth 2);
- нові таблиці й міграції;
- запис `PrBrief`;
- Prior PRs у MCP;
- нові npm-залежності;
- e2e.

## 3. Context read (ключове)

| Source | Fact |
|---|---|
| `repo-intel/types.ts:27-32,57-87,147` | `DegradedReason`, `BlastCallerRow{file,symbol,viaSymbol,line,rank}`, `BlastResult{…factsByFile?,degraded?,reason?}` |
| `repo-intel/service.ts:223-306` | Якщо flag вимкнено або індексу немає, `getBlastRadius` переходить на **fallback**: `codeIndex.symbols/references` + читання клону (повторний аналіз). Причина завжди `'no_data'`, `flag_off` не повертається ніколи |
| `service.ts:318-394` (`tryPersistentBlast`) | Файл оголошення відсікається в SQL. **Баги:** `callers.slice(0, MAX_CALLERS_PER_SYMBOL)` — глобальний кап на всі символи (`:389`); `partial` повертається з `degraded:false` (`:390-392`); `viaSymbol` без файлу оголошення |
| `repo-intel/repository.ts:205-231,503-549` | `tryGetIndexState` не ставить `degraded` для partial. `getResolvedCallers` не повертає `declFile`. `getFileFacts` → `{endpoints, crons}` |
| `repo-intel/constants.ts:34,53` | `MAX_CALLERS_PER_SYMBOL = 20`, `BFS_DEPTH = 2` (blast її не використовує) |
| `repo-intel/routes.ts:32-65`; `pipeline/incremental.ts:76-101,248` | Маршрути index-state і resync. Resync після partial лишає partial |
| `adapters/codeindex/extract.ts:182-212` | Ендпоінт = `"METHOD /path"`, шукається лише в одному рядку. Cron = cron-вираз або `job:<kind>` |
| `vendor/shared/contracts/brief.ts:17-44,65-78,116-121`; `server/test/contracts.test.ts:80-97` | `BlastRadius` без degraded/rank. `PrHistoryItem`. `PrBrief` вбудовує `BlastRadius` |
| `smart-diff/{routes,compose,service,repository}.ts`; `intent/compose.ts` | Шаблон GET без LLM: `findPr(ws, prId)`, `response:{200}`, `createXService(container, log)`, `github: () => container.github()` |
| `platform/container.ts:156-162` | `github()` кидає `ConfigError` без токена → ловимо як `unavailable/no_token` |
| `vendor/shared/adapters.ts:151-233`; `adapters/github/octokit.ts`; `adapters/mocks.ts:130` | Порт GitHub не має методу «PR за шляхами». Octokit містить graphql. Мок треба доповнити |
| client `page.tsx:37-43,83-86,141`; `OverviewTab/_components/IntentCard/*`; `DiffToolbar.tsx:40-47` | Звідки брати props. Шаблон картки й тестів. Шаблон сегментованого перемикача (`aria-pressed`) |
| `client/src/lib/hooks/{keys,intent,repo-intel}.ts` | `useRepoIntelStatus`, `useResyncRepoIntel` уже існують, але ніде не використовуються |
| `client/src/lib/github-urls.ts:24-37`; `messages/en/blast.json`; `vendor/ui/icons.tsx` | `githubBlobUrl`, i18n-ключі, потрібні іконки є. Графових бібліотек немає → власний SVG |
| `mcp-server/src/{tools/get-blast-radius.ts, domain/schemas.ts, server.ts, infra/http-api.ts, domain/ports.ts, domain/resolve.ts}` | Заглушка, allowlist із 8 маршрутів, `pickPr` → `pr_not_found` |
| INSIGHTS (server/client/mcp-server) | `compose.ts` — єдине місце, де створюється repo; `container.repoIntel` не можна spread-ити; сервер — єдиний власник похідних даних; клієнт: hook → `apiFetch`, ключі в `keys.ts`, `import type`; mcp: вхідні схеми без zod-меж, помилки без structuredContent |

## 4. Affected contracts & design

### Shared (`server/src/vendor/shared/contracts/brief.ts` → `./scripts/check-shared.sh --fix`), лише додавання

```ts
export const BlastDegradedReason = z.enum(['flag_off','index_failed','index_partial','repo_too_large','no_data']);
export const BlastStats = z.object({ symbols: z.number().int(), callers: z.number().int(),
  endpoints: z.number().int(), crons: z.number().int(), files: z.number().int() });
export const DownstreamImpactReport = DownstreamImpact.extend({ file: z.string(), truncated: z.boolean() });
export const BlastRadiusReport = BlastRadius.extend({
  downstream: z.array(DownstreamImpactReport),
  degraded: z.boolean(), reason: BlastDegradedReason.nullable(), indexed_sha: z.string().nullable(),
  stats: BlastStats, limits: z.object({ max_callers_per_symbol: z.number().int(), depth: z.literal(1) }),
});
export const PrHistoryReport = PrHistory.extend({
  status: z.enum(['ok','unavailable']), reason: z.enum(['no_token','github_error','no_files']).nullable(),
  files_considered: z.number().int(), files_total: z.number().int(),
});
```

`adapters.ts` (T5): `PathPullRef { number; title; merged_at: string|null; author }`;
`GitHubClient.listPullsTouchingPaths(repo, paths, perPath): Promise<{path; pulls: PathPullRef[]}[]>`.

### API routes (модуль `blast`)

| Route | Response | Errors | Зовнішні виклики |
|---|---|---|---|
| `GET /pulls/:id/blast` | `BlastRadiusReport` | 404 PR невідомий або з іншого workspace; 422 не-uuid | **немає**: `pr_files` + `repoIntel.getBlastRadius(…, {fallback:false})` |
| `GET /pulls/:id/history` | `PrHistoryReport` | 404; 422 | 1 GraphQL на `(prId, head_sha)`, TTL 10 хв; rate limit 30/хв |

DB: без змін і без міграцій.

### Розміщення за onion (server)

```mermaid
flowchart LR
  R["blast/routes.ts (edge)"] --> C["blast/compose.ts"]
  C --> S["blast/service.ts (app)"]
  C --> H["blast/history-service.ts (app)"]
  S --> D["blast/domain/build-report.ts (pure)"]
  H --> DH["blast/domain/history.ts (pure)"]
  S --> RP["blast/repository.ts (infra)"]
  H --> RP
  S -->|"container.repoIntel (fallback:false)"| RI["repo-intel facade"]
  H -->|"container.github() port"| GH["adapters/github/octokit.ts (GraphQL)"]
```

Сервіс не має доступу до `container.db` і `llm`. Константи імпортуються з `repo-intel/index.js`, у чистий домен ліміт передається параметром.

### Алгоритм `buildBlastReport({ result, changedFileCount, maxCallersPerSymbol })`

1. Згрупувати callers за ключем `${viaFile}::${viaSymbol}` (`viaFile` = `decl_file` з T2).
2. Відкинути `caller.file === group.file` — захист на додачу до SQL-фільтра.
3. Дедуплікувати в групі за `(file, name)`, лишаючи мінімальний `line`.
4. Викликач двох символів з'являється в обох групах, але в `stats.callers` рахується один раз (за `file::name`).
5. Відсортувати callers: rank desc → file → line. Обрізати до `maxCallersPerSymbol` і виставити `truncated`.
6. `endpoints_affected` / `crons_affected` групи — об'єднання `factsByFile[caller.file]` по callers цієї групи. Ендпоінти й крони тримати окремо.
7. Порядок `downstream`: найкращий rank desc → кількість callers desc → symbol. Групи без callers не потрапляють.
8. `changed_symbols`: спершу ті, що мають downstream, далі решта. Кап `MAX_LISTED_SYMBOLS = 100`; `stats.symbols` = повна кількість.
9. `stats`: унікальні symbols/callers/endpoints/crons + files.
10. `summary` складається з чисел, без моделі. Порожній і degraded випадки мають окремі формулювання.
11. Функція чиста: без LLM і без I/O; `degraded`/`reason`/`indexed_sha` передаються далі.

### Graph view
Власний SVG без нових залежностей; mermaid відкинуто (довелося б екранувати недовірені імена). Чиста функція `layoutGraph(report, max)` розкладає вузли в 3 колонки (symbol → caller function → endpoint/cron) з кубічними Безьє. Кап — `GRAPH_MAX_NODES`. Вузли викликачів — `<a href>` на GitHub. Є легенда, `role="img"` + `aria-label`.

### Prior PRs
- Беремо ≤20 змінених файлів, відсортованих за churn.
- GraphQL `defaultBranchRef.target.history(path:$pN, first:10){ associatedPullRequests(first:1){ number title mergedAt author } }`. **Шляхи передаються лише як variables.**
- Агрегація: overlap рахується за номером PR; поточний PR і не-merged виключаються; сортування overlap desc → merged_at desc; лишається ≤10.
- Module-level кеш з ключем `prId:headSha` і дедуплікацією запитів, що вже виконуються.
- Без токена: `unavailable/no_token` зі статусом 200. Помилка GitHub: `github_error`.

### Resync UX
- Бейдж (warn) показує причину. Для `index_partial`/`index_failed`/`no_data` поруч кнопка Resync; для `flag_off` — лише підказка `REPO_INTEL_ENABLED`.
- Після натискання: `POST /repos/:id/resync`, далі опитування `index-state`, доки не зросте `updatedAt` (≤180 с).
- Потім invalidate `prBlast` і `repoIntelState`. Якщо час вийшов — «still indexing».

## 5. Tasks

### T0 [docs] Специфікації
`server/specs/m4-blast-radius.md`, `client/specs/m4-blast-radius.md` (обидва нові, §10). `mcp-server/specs/m4-mcp.md`: розділ get_blast_radius, allowlist тепер 9. Індекси specs. Skills: mermaid-diagram.

### T1 [shared] Контракти звіту
- Зміни: `brief.ts`, потім `check-shared.sh --fix`; `server/test/contracts.test.ts`.
- Acceptance: старий тест `BlastRadius` зелений; `BlastRadiusReport` проходить `BlastRadius.parse`; неправильний `reason` відхиляється.
- Verify: `cd server && pnpm exec vitest run contracts && pnpm typecheck`; `./scripts/check-shared.sh`; `cd mcp-server && npm run typecheck`.
- Skills: zod, typescript-expert.

### T2 [server] Фасад repo-intel: точкові виправлення (зміна поведінки погоджується цим планом)
Файли: `repo-intel/{types,service,repository}.ts`; тести `repo-intel-blast.test.ts` (новий) і `repo-intel-resync.test.ts`.

Зміни:
1. `getBlastRadius(repoId, files, opts?: {fallback?: boolean})`, default `true`. З `fallback:false` не звертається ні до codeIndex, ні до клону. Причини:
   - вимкнений flag → `flag_off`;
   - немає state → `no_data`;
   - `failed` → `index_failed`;
   - `degraded` → `degradedReason ?? 'no_data'`.
2. `partial` → `degraded:true, reason:'index_partial'`, дані все одно повертаються. `indexedSha = state.lastIndexedSha`.
3. `getResolvedCallers` додатково повертає `declFile`; у рядку виклику це поле `viaFile`.
4. Кап застосовується **на групу** `(viaFile, viaSymbol)` після сортування за rank. Нове поле `BlastResult.truncated?: string[]` містить ключі обрізаних груп.
5. `resyncRepo`: якщо state ≠ `full`, після `git.sync` запускається `runFullIndex`.

Acceptance:
- з `fallback:false` `codeIndex` не викликається;
- маппінг причин правильний;
- partial дає дані з `index_partial`;
- 25 + 3 викликачі обрізаються до 20 + 3;
- `viaFile` присутній;
- **напрямок**: імпорти самого зміненого файлу не стають його викликачами;
- resync з partial запускає full;
- наявні degraded-тести зелені.

Verify: `cd server && pnpm exec vitest run repo-intel && pnpm typecheck && pnpm arch:check`.
Skills: onion-architecture, typescript-expert, security, drizzle-orm-patterns.

### T3 [server] Чистий домен `buildBlastReport`
- Файли: `blast/domain/build-report.ts`, `blast/constants.ts`, `server/test/blast-domain.test.ts`.
- Табличні тести на всі кроки алгоритму; вихід проходить `BlastRadiusReport` і `BlastRadius`; домен не імпортує fastify/drizzle/adapters/llm.
- Verify: `cd server && pnpm exec vitest run blast-domain`.

### T4 [server] Модуль `blast` + `GET /pulls/:id/blast`
Файли: `blast/{repository,service,compose,routes}.ts`, `modules/index.ts`; тести `blast-service.test.ts`, `blast.it.test.ts`.

Поведінка сервісу:
- PR не знайдено → 404;
- 0 змінених файлів → порожній звіт, фасад не викликається;
- інакше **рівно один** виклик фасаду з `{fallback:false}`;
- `log.info({prId, repoId, files, degraded, reason, symbols, callers, endpoints, crons, ms}, 'blast radius: read precomputed repo-intel index (no re-parse, no LLM)')`.

Маршрут: `{ params: IdParams, response: { 200: BlastRadiusReport } }`.

Acceptance:
- unit: 404; без файлів; один виклик; лог;
- `.it`: seed повного індексу → 200 з групою, ендпоінтом і окремим cron; PR з іншого workspace → 404; не-uuid → 422; partial → `index_partial`;
- arch:check зелений, baseline не росте.

Verify: `cd server && pnpm exec vitest run blast && pnpm typecheck && pnpm arch:check`.
Skills: onion-architecture, typescript-expert, security, fastify-best-practices, drizzle-orm-patterns, zod.

### T5 [server] Prior PRs: порт GitHub + GraphQL + `GET /pulls/:id/history`
- Файли:
  - `vendor/shared/adapters.ts` (потім `--fix`), `adapters/github/octokit.ts`, нові `adapters/github/path-history.ts` (чистий білдер і парсер) та `adapters/mocks.ts`;
  - `blast/domain/history.ts`, `blast/history-service.ts`, маршрут, тест `pr-history.test.ts`.
- Acceptance:
  - шлях `a"){x}` потрапляє лише у variables;
  - агрегація, виключення поточного PR, порядок, ≤10;
  - кеш у межах TTL і зміна head_sha;
  - no_token і github_error;
  - rate limit;
  - `mcp-server` typecheck.
- Verify: `cd server && pnpm exec vitest run pr-history contracts && pnpm typecheck && pnpm arch:check`; `./scripts/check-shared.sh`.

### T6 [client] Hooks, ключі, i18n
- Новий `lib/hooks/blast.ts`:
  - `usePrBlast` (60 с);
  - `usePrHistory` (10 хв);
  - `useBlastResync` поверх наявних `useResyncRepoIntel`/`useRepoIntelStatus`.
- Ключі `prBlast`, `prHistory` у `keys.ts` (+ `keys.test`).
- `blast.json`: title, loadFailed, retry, degraded.badge/reason.*/flagOffHint, resync*, noSymbols, truncated, moreSymbols, legend.*, openOnGithub, prior.*; `callerCount` переведено на ICU plural.
- Verify: `cd client && pnpm vitest run keys && pnpm typecheck && pnpm lint && pnpm arch:check`.

### T7 [client] `BlastRadiusCard` + розкладка Overview
- Нова тека `OverviewTab/_components/BlastRadiusCard/` з `BlastRadiusCard.tsx`, `index.ts`, `styles.ts`, `constants.ts`, `helpers.ts` (+test), `BlastRadiusCard.test.tsx` і підкомпонентами `StatRow`, `BlastTree`, `DegradedBadge`.
- `OverviewTab.tsx`: сітка Intent | Blast; `page.tsx` передає `repoId`, `repoFullName`, `headSha`.
- Стани: loading, error+retry, no symbols, no callers, degraded+resync, flag_off без кнопки, full.
- Дерево:
  - кожен символ розгортається й згортається;
  - рядки `↳ file:line` через `MonoLink` на GitHub, праворуч — функція-викликач;
  - ендпоінти й крони — окремими чипами;
  - якщо callers обрізано, підпис бере ліміт з відповіді.
- RTL-тест: точний `href` `https://github.com/acme/api/blob/<indexed_sha>/src/a.ts#L23` + `target=_blank`; resync flow.
- Verify: `cd client && pnpm vitest run BlastRadiusCard && pnpm typecheck && pnpm lint && pnpm arch:check`.

### T8 [client] Graph view
- Новий `BlastGraph/` (компонент + `layoutGraph` + тести).
- Перемикач з `aria-pressed`.
- Порожній граф показує `graph.empty`.
- Verify: `cd client && pnpm vitest run BlastGraph BlastRadiusCard`.

### T9 [client] Prior PRs
- Новий `PriorPrs/`: блок, згорнутий за замовчуванням.
- Рядки: `#N title` (посилання `githubPrUrl`), автор, дата merge, overlap.
- Стани: empty, no_token (посилання на налаштування), error. Помилка Prior PRs не ламає картку.
- Verify: `cd client && pnpm vitest run PriorPrs`.

### T10 [mcp-server] Справжній `get_blast_radius`
- Port `getBlastRadius(prId)`. Allowlist отримує 9-й маршрут `GET /pulls/:id/blast`.
- Tool: `parseRepoArg` → `pickRepo` → `pickPr` → `refreshPull` → `getBlastRadius`.
- Вихід — дані маршруту **без перерахунку** (F1): `{repo, pr, summary, degraded, reason, stats, indexed_sha, limits, changed_symbols, downstream[{symbol, file, callers (≤ серверного MAX_CALLERS_PER_SYMBOL, як в UI), endpoints_affected, crons_affected, truncated}], next_step?}`. Запобіжник — лише ≤50 груп / ≤100 changed_symbols і бюджет < 36 000 символів (`truncated` + `next_step`).
- Тексти проходять `sanitize`; вхідні аргументи без zod-меж.
- `next_step` залежить від причини: partial / no_data / index_failed / flag_off.
- Опис: *"Impact map of a pull request from DevDigest's precomputed code index: symbols declared in the changed files, their callers (file:line) and the HTTP endpoints and cron jobs that depend on them. Call it before reviewing or merging a PR to see what else the change can break."* Title "Get PR blast radius", `READ_ONLY`.
- Тести:
  - allowlist;
  - happy path: вихід MCP == відповідь маршруту для фікстури демо-розміру (12 callers, без обрізання);
  - невідомий PR → `isError` + Next step;
  - degraded → `next_step`;
  - budget < 36 000;
  - у `tools/list` немає "not_implemented".
- Оновити README/AGENTS mcp-server.
- Verify: `cd mcp-server && npm run typecheck && npm test`.

### T11 [docs] Документація
- `server/README.md`: API map + розділ «Blast radius routes».
- `repo-intel/README.md`: fallback і resync partial→full.
- `client/README.md`, `mcp-server/README.md`, кореневий `README.md`.

### T12 [all] Фінальні перевірки + демо
- `cd server && pnpm typecheck && pnpm test && pnpm arch:check`
- `cd client && pnpm typecheck && pnpm lint && pnpm test && pnpm arch:check`
- `cd mcp-server && npm run typecheck && npm test`
- `./scripts/check-shared.sh`
- baseline dependency-cruiser без змін
- далі ручний чекліст §11 (виконує користувач)

## 6. Order

Main session (гілка, збереження плану) → T0 → T1 → T2 → T3 → T4 → (T5 ∥ T6) → T7 → (T8 ∥ T9).
Окремо: (T1, T4) → T10.
Усе → T11 → T12.

## 7. Test plan

- **server unit:** contracts, repo-intel-blast/resync, blast-domain, blast-service, pr-history.
- **server `.it`:** blast (потрібен Docker).
- **client:** keys, BlastRadiusCard + helpers, BlastGraph, PriorPrs.
- **mcp-server:** http-api, tools/blast-radius, budget, server.test.
- e2e не запускаємо.

## 8. Decisions & risks

**Рішення**
- **D1. `BlastRadiusReport` через `extend`.** Відповідь лишається валідним `BlastRadius`, а `PrBrief` і збережений `pr_brief` не змінюються. Варіант з optional-полями в `BlastRadius` порушує правило zod про optional; обгортка відповіді дає глибшу вкладеність у MCP.
- **D2. Rank не виносимо в контракт.** Порядок задає сервер, і він же єдиний власник цього порядку.
- **D3. Посилання будуються на `indexed_sha`** (fallback — `head_sha`).
- **D4. `fallback:false`.** Повторний аналіз через ripgrep суперечить P2.
- **D5. Prior PRs — GraphQL.** Альтернативи: REST N+M запитів; евристика `git log`; лише локальні ~50 PR.
- **D6. Resync з partial → повний реіндекс.**

**Ризики**
- **R1.** Реальну форму `BlastResult` і статус індексу локального репо planner не перевіряв: хук заборонив curl. Перевірити `GET /repos/b84b2b8b…/index-state` → `status:"full"`, `indexerVersion: 2`.
- **R2.** Індекс збудовано по дефолтній гілці. Символи, які PR лише додає, невидимі; перейменування файлу не збігаються.
- **R3.** `extractEndpoints` бачить лише однорядкові маршрути. Через це демо-PR обрано з викликачами в однорядкових routes.
- **R4.** `line` викликача — перше входження.
- **R5.** Fine-grained PAT потребує Contents:read + Pull requests:read, інакше буде `github_error`.
- **R6.** Зміни shared можуть зламати typecheck mcp-server (перевірки в T1/T5).
- **R7.** Великі PR: `MAX_LISTED_SYMBOLS`, `GRAPH_MAX_NODES`, MCP-капи.
- **R8.** Повний реіндекс може знову дати partial (soft budget 110 с).
- **R9.** `GET /repos/:id/index-state` без workspace-scope — уже наявна проблема.

### Зміни поза пакетами

| Область | Зміна | Хто |
|---|---|---|
| Гілка | `feat/blast-radius` з `feat/m4-mcp` | main session |
| CI | Без змін; перевірити, що `mcp-server.yml` спрацьовує на `server/src/vendor/shared/**` | main session |
| routing.json, lockfiles, CLAUDE.md | Без змін (нових залежностей немає) | — |
| INSIGHTS | Через `engineering-insights` наприкінці | main session |
| PR | Опис, ролі субагентів, відео | main session + користувач |

## 9. Notes for reviewers

- **Межі:** blast → `container.repoIntel` / `container.github()`. Домен чистий. Без `db`/`llm`.
- **Недовірені дані:**
  - шляхи файлів → лише GraphQL variables;
  - імена → React-текст; `href` лише через `githubBlobUrl`.
- **Rate limit:** history 30/хв + кеш.
- **MCP:** +1 GET-маршрут, deny-by-default збережено; вивід проходить `sanitize`.

## 10. Spec drafts

**10A `server/specs/m4-blast-radius.md`:** мета; маршрути `/blast` і `/history`; поведінка (алгоритм §4); маппінг станів індексу (full / partial / failed / none / flag_off); resync non-full → full; обмеження (дефолтна гілка, depth 1, однорядкові ендпоінти); приймання за P1/P2.

**10B `client/specs/m4-blast-radius.md`:** розкладка Overview; шапка, stat row, перемикач; tree (callers, chips, truncated); SVG graph; стани; Prior PRs; i18n; hooks.

**10C `mcp-server/specs/m4-mcp.md`:** `get_blast_radius(repo, pr)` → стисла карта з тими самими даними, що в студії; read-only; allowlist тепер 9.

## 11. Демо-сценарій («Як перевірити»)

**Підготовка (користувач):**
- a) `./scripts/dev.sh`. Перевірити, що `index-state` повертає `status:"full"`; якщо ні — Resync.
- a2) **Освіжити індекс (F2):** Resync для `123QWQ123/dev-digest` і дочекатися `index-state.lastIndexedSha` = голова `origin/main`, статус `full`.
- b) Гілка `demo/blast-get-context`: зміна тіла `getContext` у `server/src/modules/_shared/context.ts` без зміни сигнатури. Відкрити з неї PR.
- c) Гілка з PR, що змінює `e2e/run.ts` (F3: 4 символи, 0 викликачів; після a2 перевірити, що символи є, а викликачів немає).
- d) Імпортувати обидва PR у студію.
- e) Пройти сценарій насухо. Якщо викликачів <2 або ендпоінтів 0, взяти інший хелпер.

| # | Крок | Що показати | Критерій |
|---|---|---|---|
| 1 | PR (b) → Overview → Blast radius | Рядок підсумків | P1 |
| 2 | Розгорнути `getContext()` | Callers `file:line` і ендпоінти (`GET /agents`, `GET /pulls/:id`, …). Cron: 0 у цьому репо (F4); окремі чипи кронів доведено тестами | P1; P3 tree/rank |
| 3 | Відкрити 1–2 callers | `import { getContext }` і виклик на показаному рядку. Це споживачі, а не залежності | P1 ≥2 callers; P2 напрямок |
| 4 | Клік на `file:line` | GitHub `blob/<indexed_sha>/…#L<line>` | P1 |
| 5a | Graph/Tree, Prior PRs | Граф, легенда, список PR | P3 |
| 5b | PR (c) | Текст «no downstream callers» | P1 |
| 5c | `docker compose exec postgres psql -U devdigest -d devdigest -c "UPDATE repo_index_state SET status='partial' WHERE repo_id='b84b2b8b-f4e8-4586-9a1e-697908cbdb24';"` → оновити сторінку (**ніколи не `down -v`**) | Бейдж partial + Resync → full → бейдж зникає | P1; P2; P3 resync |
| 5d | (опційно) `REPO_INTEL_ENABLED=false` | Бейдж `flag_off` без кнопки | P2 |
| 6 | Claude Code: «Покажи карту впливу PR #<b> у 123QWQ123/dev-digest» | `get_blast_radius` → та сама карта | P1 MCP; P2 |
| 6b | `pr: 9999` | `isError` + Next step | P2 |
| 7 | Одне речення | «Карта не викликає модель і не парсить репо заново: вона читає індекс, який repo-intel порахував під час індексації; у лозі видно "read precomputed repo-intel index (no re-parse, no LLM)"» | P2 |

Після запису закрити PR (b) і (c) командою `gh pr close N --delete-branch`.

## Implementation log
<!-- filled by implementer -->
- T0 ✅ 2026-12-06 22:50 — files: server/specs/m4-blast-radius.md, client/specs/m4-blast-radius.md (new), mcp-server/specs/m4-mcp.md, server/specs/README.md, client/specs/README.md; verify: docs only (no command)
- T1 ✅ 2026-12-06 22:52 — files: server/src/vendor/shared/contracts/brief.ts (+client copy via check-shared --fix), server/test/contracts.test.ts; verify: `pnpm test contracts` → 12 passed; server typecheck ok; check-shared ok; mcp-server typecheck ok (the plan's direct vitest invocation is blocked by agent-guard; used the package test script with a filter)
- T2 ✅ 2026-12-06 22:55 — files: server/src/modules/repo-intel/{types,service,repository}.ts, server/test/repo-intel-blast.test.ts (new), server/test/repo-intel-resync-full.test.ts (new); verify: `pnpm test repo-intel` → 39 passed; typecheck ok; arch:check no violations; full `pnpm test` → 399 passed (one earlier run had 1 failed file, passed on rerun)
- T3 ✅ 2026-12-06 22:58 — files: server/src/modules/blast/{constants.ts,index.ts,domain/build-report.ts}, server/test/blast-domain.test.ts; verify: `pnpm test blast-domain` → 11 passed (the plan's `pnpm exec vitest run` form is blocked by agent-guard)
- T4 ✅ 2026-12-06 22:59 — files: server/src/modules/blast/{repository,service,compose,routes}.ts, server/src/modules/index.ts, server/test/{blast-service,blast.it}.test.ts; verify: `pnpm test blast` → 4 files / 32 passed (service 5, it 5 incl. direction/self-reference case); typecheck ok; arch:check no violations (baseline unchanged); full `pnpm test` → 46 files / 420 passed
- T5 ✅ 2026-12-06 23:03 — files: server/src/vendor/shared/adapters.ts (+client copy via check-shared --fix), server/src/adapters/github/{octokit,path-history}.ts, server/src/adapters/mocks.ts, server/src/modules/blast/{constants,repository,compose,routes,history-service}.ts, blast/domain/history.ts, server/test/{pr-history,blast.it}.test.ts; verify: `pnpm test pr-history blast` → 5 files / 43 passed (pr-history 9, IT incl. history 200/404/422 + 429 on the 31st request); typecheck ok; arch:check no violations; full `pnpm test` → 47 files / 431 passed; check-shared ok; mcp-server typecheck ok
- T6 ✅ 2026-12-06 23:05 — files: client/src/lib/hooks/{blast.ts (new),keys.ts,keys.test.ts}, client/messages/en/blast.json; verify: `pnpm test keys` → 2 files / 5 passed; typecheck ok; lint ok; arch:check no violations; full client `pnpm test` ran (see report)
- T7 ✅ 2026-12-07 00:00 — files: client/src/app/repos/[repoId]/pulls/[number]/_components/OverviewTab/{OverviewTab.tsx,_components/BlastRadiusCard/**} (card, StatRow, BlastTree, DegradedBadge, ViewSwitch, helpers(+test), constants, styles, BlastRadiusCard.test.tsx), pulls/[number]/page.tsx, messages/en/blast.json (+prior.settingsLink); verify: `pnpm test BlastRadiusCard` → pass (10 card tests + helpers 3); typecheck/lint/arch:check ok
- T8 ✅ 2026-12-07 00:00 — files: BlastRadiusCard/_components/BlastGraph/{BlastGraph.tsx,layout.ts,layout.test.ts,constants.ts,styles.ts,index.ts}; verify: `pnpm test BlastGraph BlastRadiusCard` → 3 files / 16 passed
- T9 ✅ 2026-12-07 00:00 — files: client BlastRadiusCard/_components/PriorPrs/*; server/src/modules/blast/domain/history.ts (+ pr-history.test.ts) for the extra fix: a merged current PR drops PRs merged after it (cutoff = its own merged_at as listed by GitHub's path history, no DB field/migration needed since pull_requests has no merged_at); verify: `pnpm test pr-history` → 10 passed; client PriorPrs flows covered in BlastRadiusCard.test.tsx
- T10 ✅ 2026-12-07 00:01 — files: mcp-server/src/{tools/get-blast-radius.ts,server.ts,domain/{ports,schemas}.ts,infra/http-api.ts}, test/{support.ts,server.test.ts,tools/{blast-radius,simple-tools}.test.ts,infra/http-api.test.ts}; verify: `npm run typecheck` ok; `npm test` → 15 files / 186 passed (MCP output == route fixture for 12 callers)
- T11 ✅ 2026-12-07 00:02 — files: README.md, server/README.md, server/src/modules/repo-intel/{README.md,service.ts (stale "always degraded in T1" comment)}, client/README.md, mcp-server/{README.md,AGENTS.md}; verify: docs only; server typecheck ok
- T12 ✅ 2026-12-07 00:03 — automated checks: server typecheck ok, test 47 files / 432 passed, arch:check clean; client typecheck ok, lint ok, test 44 files / 185 passed, arch:check clean; mcp-server typecheck ok, test 186 passed; check-shared in sync; dependency-cruiser baselines unchanged (no diff). Manual demo (§11) left to the user.
