# Development Plan: Чотири нові project-субагенти — test-writer, architecture-reviewer, plan-verifier, doc-writer

- Status: DONE        <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 1
- Date: 2026-12-02
- Modules: tooling (`.claude/agents`, `.claude/hooks`, `CLAUDE.md`) — product-модулі server | client | reviewer-core | e2e НЕ змінюються

> **Хто виконує.** Цей план виконує **головна сесія**, а не `implementer`: `agent-guard.sh implementer`
> блокує будь-які правки `.claude/*` і `CLAUDE.md` (`.claude/hooks/agent-guard.sh:58`). Тому кожна задача
> має Verify-крок, який головна сесія запускає сама (тест хука з JSON на stdin, перевірки frontmatter,
> live dry run після перезапуску Claude Code). Implementation log веде головна сесія.

## 1. Goal & done criteria

Користувач отримує чотири нових субагенти з механічно забезпеченими межами (hook), які вписуються в
пайплайн planner → implementer → reviews → `/pr-self-review` і не дублюють наявних агентів та
`/pr-self-review`.

- [ ] `.claude/hooks/agent-guard.sh` знає ролі `test-writer`, `architecture-reviewer`, `plan-verifier`,
      `doc-writer`; невідома/порожня роль блокується (fail-closed); поведінка `planner`/`implementer` не змінилась.
- [ ] Є таблична самоперевірка хука `.claude/hooks/tests/agent-guard.test.sh`, яка проходить (exit 0) і
      покриває всі 6 ролей, у тому числі регресійні кейси planner/implementer.
- [ ] `.claude/agents/test-writer.md` — пише тести (client RTL+Vitest; server/reviewer-core Vitest +
      Fastify inject), застосовує скіли за `routing.json`; Write/Edit поза тестовими шляхами блокуються хуком.
- [ ] `.claude/agents/architecture-reviewer.md` — строго read-only (без Write/Edit; Bash лише з allowlist
      хука), запускає `pnpm arch:check` read-only, ніколи не чіпає baseline; findings з доказами.
- [ ] `.claude/agents/plan-verifier.md` — read-only; вердикт по КОЖНОМУ пункту плану з доказами;
      forward (missing) і backward (extra) трасування окремими списками.
- [ ] `.claude/agents/doc-writer.md` — пише лише Markdown у затверджених секціях (section map), з Mermaid
      через скіл `mermaid-diagram`; поза allowlist шляхів запис блокується хуком.
- [ ] `.claude/agents/README.md` оновлено (таблиця, пайплайн, секції агентів, Guard hook, джерела, власні
      рішення); незакомічені правки в робочому дереві збережено.
- [ ] `CLAUDE.md` має один рядок-покажчик на `.claude/agents/README.md` (якщо користувач погодить, див. рішення).
- [ ] Після перезапуску Claude Code live dry run кожного агента показує очікуваний блок і очікуваний дозвіл.

## 2. Scope

- In scope:
  - 4 нові файли агентів у `.claude/agents/`;
  - розширення `.claude/hooks/agent-guard.sh` новими ролями + fail-closed для невідомої ролі;
  - новий тестовий скрипт хука `.claude/hooks/tests/agent-guard.test.sh`;
  - оновлення `.claude/agents/README.md` та рядок у `CLAUDE.md`.
- Out of scope:
  - зміни product-коду, тестів, CI, lockfile-ів, залежностей (MSW, Stryker тощо не додаються);
  - агент security-review (лишається окремим, «not in this folder yet»);
  - e2e-флоу (`e2e/specs/*.flow.json`) — test-writer їх не пише;
  - зміни шаблону `planner.md` / процесу `implementer.md` (можливий follow-up: дозволити в плані задачі,
    адресовані test-writer / doc-writer);
  - створення нових розділів у `docs/` (doc-writer лише пропонує, якщо користувач не вирішить інакше);
  - зміни `/pr-self-review`, `routing.json`, `.claude/settings.json`.

## 3. Context read

| Source | Key constraint / fact |
|---|---|
| `CLAUDE.md` (Map, Cross-package gotchas, Session protocol) | 4 незалежні пакети; shared скопійовано (server канонічний); reviewer-core як TS-source; API лише 127.0.0.1; ніколи `docker compose down -v`; `/pr-self-review` запускає користувач вручну |
| `.claude/hooks/agent-guard.sh:2-4` | хук під'єднано через frontmatter `hooks:` агента, аргумент = роль; діє лише всередині субагента |
| `.claude/hooks/agent-guard.sh:22-29` | спільні блоки для всіх ролей: git write, `gh`, docker/psql, `PR_SELF_REVIEW_SKIP`, `arch:baseline`, `db:(migrate|seed|push)`, `pnpm|npm … add/install/…/exec/dlx`, `sudo/curl/wget` |
| `.claude/hooks/agent-guard.sh:28` | `pnpm exec` заблоковано для всіх → нові агенти мають використовувати форму `pnpm vitest run …` / `pnpm depcruise …`, а не `pnpm exec …` (TESTING.md:69 пише `pnpm exec vitest`) |
| `.claude/hooks/agent-guard.sh:31-38` | planner: заборона пакетних скриптів, мутацій файлів у shell (`rm mv cp mkdir touch tee chmod ln truncate dd patch`), `sed -i`, `--fix`, редиректу у файл — зразок для read-only ролей |
| `.claude/hooks/agent-guard.sh:42-48` | Write/Edit: нормалізація шляху (python `normpath`), блок запису поза репо |
| `.claude/hooks/agent-guard.sh:56-63` | implementer: заборона `.claude/*`, `CLAUDE.md`, `.github/*`, lockfile-ів, `client/src/vendor/shared/*`, `.env*` — тому план виконує головна сесія |
| `.claude/hooks/agent-guard.sh:67` | невідома роль → `exit 0` (fail-open) — виправити на fail-closed |
| `.claude/agents/planner.md:1-17` | frontmatter-патерн: `tools`, `disallowedTools`, `model: opus`, `skills:` preload, `hooks.PreToolUse` з matcher `Bash|Write|Edit|MultiEdit|NotebookEdit` |
| `.claude/agents/implementer.md:1-17` | `model: sonnet`, `permissionMode: acceptEdits`, `tools: … Skill`, `disallowedTools: Agent, WebFetch, WebSearch, NotebookEdit` |
| `.claude/agents/implementer.md:44-79` | «Skill coverage»: union routing.json на кожен файл, Skill tool перед правкою; snapshot мапи |
| `.claude/agents/implementer.md:102-105` | implementer робить лише self-check диф ↔ план, НЕ оцінює архітектуру/безпеку → plan-verifier і architecture-reviewer не дублюють його, а перевіряють незалежно |
| `.claude/agents/implementer.md:116-151` | формат звіту з фіксованими заголовками; секція «Notes for architecture & security reviewers» — вхід для architecture-reviewer |
| `.claude/agents/researcher.md:1-6` | researcher без хука (лише prompt rules), sonnet; поза пайплайном |
| `.claude/agents/README.md:9-13` | (робоче дерево, незакомічені правки) таблиця з колонками Agent/Responsibility/Model/Can change files/Hook-enforced/Input → Output/File |
| `.claude/agents/README.md:20-34` | пайплайн ASCII; рядок 27 «architecture review / security review (separate agents, not in this folder yet)»; рядок 34 «None of the three agents can spawn» |
| `.claude/agents/README.md:114-125` | розділ Guard hook: pattern-matching, не sandbox; після зміни frontmatter — перезапуск Claude Code |
| `.claude/agents/README.md:127-162` | таблиця джерел, список «Our own design choices», чекліст «Adding or changing an agent» (hook + direct test + live run after restart) |
| `.claude/skills/pr-self-review/SKILL.md:3` | `/pr-self-review`: per-skill review змінених файлів + детерміновані перевірки + PASS/BLOCK gate; лише звітує |
| `.claude/skills/pr-self-review/references/severity-rubric.md:3-13` | шкала `critical|major|minor`; pre-existing ніколи не critical («`minor` with `rule: pre-existing`»); «do not invent a stricter scale» |
| `.claude/skills/pr-self-review/routing.json:3-11` | `**/*.md` виключено з review (крім `docs/agent-prompts/**`) → документація doc-writer не проходить skill-review у `/pr-self-review` |
| `.claude/skills/pr-self-review/routing.json:14` | `mermaid-diagram` — `notReviewSkills` (лише авторинг) |
| `.claude/skills/pr-self-review/routing.json:33-36,52-55,64-67,69-75` | тести: `server/test/**` → typescript-expert; client `*.test.{ts,tsx}`, `client/src/test/**` → react-testing-library; `reviewer-core/test/**`, `e2e/**` → typescript-expert; будь-який файл з `from 'zod'` → + zod |
| `.claude/skills/pr-self-review/routing.json:77-82` | per-package checks: server `arch:check`+`typecheck`; client `arch:check`+`lint`+`typecheck`; reviewer-core `typecheck` |
| `TESTING.md:8-23` | «typological, not exhaustive»: поведінка на швах, мокаємо зовнішній світ, одна реальна інтеграція на workflow |
| `TESTING.md:37-39` | client: RTL + jsdom, `fetch` мокається, без API |
| `TESTING.md:68-72` | команди unit/integration/arch:check |
| `TESTING.md:82-85` | інтеграційні тести мусять закінчуватись `*.it.test.ts` (і лише вони імпортують `test/helpers/pg.ts`) |
| `TESTING.md:90-91` | герметично: `src/adapters/mocks.ts` (MockLLMProvider, MockGitClient) |
| `TESTING.md:97-98` | `server/clones/**` — runtime-дані (там лежить клон цього ж репо → шум у grep; агенти мають виключати) |
| `server/vitest.config.ts` (`include`) | `test/**/*.test.ts`, `src/**/*.test.ts`; testTimeout 120 s (testcontainers) |
| `client/vitest.config.ts` (`include`, `setupFiles`) | `src/**/*.test.{ts,tsx}`; setup `./src/test/setup.ts` |
| `reviewer-core/vitest.config.ts` (`include`) | `test/**/*.test.ts`, `src/**/*.test.ts` |
| `client/package.json:12` | `arch:check` = `depcruise src … --output-type err` БЕЗ `--ignore-known`; client baseline-файлу немає (є лише `server/.dependency-cruiser-known-violations.json`) |
| `client/.dependency-cruiser.cjs:6-7` | коментар згадує `pnpm arch:baseline`, але скрипта/файлу baseline у client немає — розбіжність docs-vs-code (не виправляємо, лише враховуємо) |
| `client/package.json:31-45` | є `@testing-library/react`, `jest-dom`, `user-event`, `vitest`; **MSW немає** |
| `server/package.json:11-14` | `typecheck` включає `tsconfig.test.json`; `arch:check --ignore-known`; `arch:baseline` |
| `server/.dependency-cruiser-known-violations.json` | `[]` — baseline порожній |
| `server/INSIGHTS.md:21` | arch baseline `[]` — «fix, don't baseline» |
| `server/INSIGHTS.md:33` | dependency-cruiser 17.4.3; baseline через `depcruise-baseline` bin |
| `server/INSIGHTS.md:35` | тести тепер type-check-аються (`tsc -p tsconfig.test.json`) → test-writer мусить проганяти `pnpm typecheck` |
| `server/INSIGHTS.md:36` | `MockGitClient.readFile` повертає `''`, реальний кидає — тест-райтер не має «вірити» мокам як специфікації |
| `server/src/adapters/index.ts:12` | `export * from './mocks.js'` — `mocks.ts` є product-кодом → test-writer НЕ редагує, а ескалує |
| `server/AGENTS.md:23,40,44` | `.it.test.ts` правило; «Writing tests → TESTING.md»; «Design decisions, ADRs → docs/» |
| `client/INSIGHTS.md:11` | `pnpm build` при запущеному `next dev` псує `.next` → `build` заблокувати для всіх нових ролей |
| `client/INSIGHTS.md:24-25` | RTL нормалізує пробіли (`getByText`); vitest-фільтр по шляху з `[...]` не працює — фільтрувати за іменем файлу |
| `client/INSIGHTS.md:29,36` | `userEvent.setup()`, не `fireEvent`; `vi.mock` матчить точний specifier |
| `client/INSIGHTS.md:17,39` | UI імпортує `ApiError` з `@/lib/api-error`; client лише `import type` з shared — релевантно для architecture-reviewer |
| `reviewer-core/INSIGHTS.md:24` | `OpenRouterProvider` у reviewer-core — єдиний санкціонований адаптер; architecture-reviewer не має це флагати |
| `server/tsconfig.json:21-26` | path alias `@devdigest/reviewer-core` → `../reviewer-core/src` (TS-source, без emit) |
| `scripts/check-shared.sh:4-5,10-14` | без `--fix` — лише `diff -r` (read-only); з `--fix` — `rsync --delete` |
| `.claude/skills/onion-architecture/SKILL.md` §3, §6, §7 (preloaded) | ✅/👀 правила; рев'ю-чекліст; baseline тільки зменшується |
| `.claude/skills/onion-architecture/references/enforcement.md:12` | `depcruise … --output-type err` без `--ignore-known` показує ВСІ порушення |
| `.claude/skills/onion-architecture/references/enforcement.md:45-50,61-69` | baseline only shrinks; сліпі зони інструмента (`container.db`, service locator, `$inferSelect`, логіка не в тому шарі) |
| `.claude/skills/frontend-architecture/SKILL.md` §7, §10 (preloaded) | import boundaries, review checklist |
| `.claude/skills/react-testing-library/SKILL.md:10-18` | use-case coverage > code coverage; поведінка, не реалізація; мок лише на межах; кожен тест виправдовує існування |
| `.claude/skills/typescript-expert/SKILL.md:15-21` | скіл радить «switch to another subagent and stop» — у test-writer це заборонено (no Agent); інструкцію агента має бути пріоритетнішою |
| `.claude/skills/mermaid-diagram/SKILL.md:16-19,23-37` | «diagrams clarify, not decorate»; тип діаграми за змістом (decision guide); «validate before sharing» (Live Editor / `mmdc`) |
| `README.md:25-63` | root Architecture: Mermaid flowchart + посилання на package README з «deeper diagrams» |
| `server/docs/README.md:3-6` (так само client/, reviewer-core/, e2e/docs) | design notes і ADR пакета, одна тема на файл, kebab-case; посилання з AGENTS.md лише якщо агенту треба знати |
| `client/specs/README.md:3-6`, `server/specs/README.md:3-6` | specs = WHAT before building → вхід, не ціль doc-writer |
| `e2e/docs/specs/README.md:3-5` | markdown-специфікації флоу, не виконувані → не ціль doc-writer |
| `docs/agent-prompts/README.md:15-17` | DB — source of truth для промптів review-агентів; файли — оригінали → doc-writer не редагує |
| `docs/skill-samples/README.md:3` | артефакти для import-флоу, не документація |
| `server/src/modules/repo-intel/README.md` (існує) | модульний README всередині `src/` — легітимна документаційна ціль |
| Research: `scratchpad/research/test-writer.md` | правила 1–15 з URL (див. §8 «Джерела») |
| Research: `scratchpad/research/architecture-reviewer.md` | правила 1–15 з URL |
| Research: `scratchpad/research/plan-verifier.md` | правила 1–8 + «Rules proposed» 1–12 |
| Research: `scratchpad/research/doc-writer.md` | правила 1–10 з URL |

## 4. Affected modules & contracts

- Shared schemas: — (не змінюються)
- API routes: —
- DB tables: —
- Client: —
- Tooling-контракти (нові/змінені):
  - **Hook CLI:** `agent-guard.sh <role>`; `role ∈ {planner, implementer, test-writer, architecture-reviewer, plan-verifier, doc-writer}`; stdin = PreToolUse JSON (`.tool_name`, `.tool_input.command`, `.tool_input.file_path|notebook_path`); exit 0 = allow, exit 2 = block (stderr → субагенту). Невідома/порожня роль → exit 2.
  - **Frontmatter кожного нового агента** (ті ж поля, що в `planner.md:1-17` / `implementer.md:1-17`):
    ```yaml
    name: <file-basename>
    description: <коли делегувати; 2–4 речення; не-цілі>
    tools: <allowlist>
    disallowedTools: <list>
    model: sonnet|opus
    skills: [<preload>]          # опційно
    permissionMode: acceptEdits  # лише для ролей, що пишуть файли
    hooks:
      PreToolUse:
        - matcher: "Bash|Write|Edit|MultiEdit|NotebookEdit"
          hooks:
            - type: command
              command: "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/agent-guard.sh <role>"
    ```

### 4.1 Зведена специфікація агентів

| | test-writer | architecture-reviewer | plan-verifier | doc-writer |
|---|---|---|---|---|
| **Відповідальність** | Тести поведінки за spec/plan/баг-описом: client (RTL+Vitest, jsdom), server (Vitest, Fastify `inject`, моки з `adapters/mocks.ts`), reviewer-core (Vitest) | Перевірка архітектурних меж змін: onion (server), frontend-architecture (client), cross-package правила CLAUDE.md; findings з доказами | Перевірка готового коду проти КОЖНОГО пункту плану + specs, на які план посилається; forward/backward трасування | Документація реалізованих фіч: plan/матеріали → Markdown у відповідну секцію, з Mermaid; лише те, що робить код |
| **Не-цілі** | product-код (навіть `mocks.ts`, `data-testid`, експорти); e2e flow JSON; нові залежності (MSW, Stryker); тести «для покриття»; ослаблення asserts; фікси багів | фікси, Write/Edit; оновлення baseline; per-skill style review і gate-вердикт (це `/pr-self-review`); security review; оцінка відповідності плану | фікси, код, стильові поради; оцінка якості плану (validation ≠ verification); архітектурна/безпекова оцінка; skill-compliance (це `/pr-self-review`) | specs, плани, промпти `docs/agent-prompts/`, `INSIGHTS.md`/`AGENTS.md`/`CLAUDE.md`, код; вигадані альтернативи в ADR; опис запланованого як реалізованого; нові розділи `docs/` без рішення користувача |
| **Model** | sonnet | opus | opus | sonnet |
| **tools** | Read, Grep, Glob, Edit, Write, Bash, Skill | Read, Grep, Glob, Bash | Read, Grep, Glob, Bash | Read, Grep, Glob, Edit, Write, Bash |
| **disallowedTools** | Agent, WebFetch, WebSearch, NotebookEdit | Write, Edit, NotebookEdit, Agent, WebFetch, WebSearch, Skill | Write, Edit, NotebookEdit, Agent, WebFetch, WebSearch, Skill | Agent, WebFetch, WebSearch, NotebookEdit, Skill |
| **skills preload** | — (скіли викликаються через Skill tool за routing.json, як `implementer.md:70-73`) | onion-architecture, frontend-architecture | — | mermaid-diagram |
| **permissionMode** | acceptEdits | — | — | acceptEdits |
| **Hook role** | `test-writer` | `architecture-reviewer` | `plan-verifier` | `doc-writer` |
| **Вхід** | target (файли/фіча) + джерело очікуваної поведінки (spec, plan+T-id, або опис бага) + пакет; опц. Implementation Report | scope: diff base (за замовч. `git merge-base origin/main HEAD` + робоче дерево) або список шляхів; опц. план (розділ 9) і секція «Notes for … reviewers» звіту implementer | шлях до плану (Status `DONE`/`BLOCKED`/`IN PROGRESS`); diff base (за замовч. merge-base); specs з плану; опц. Implementation Report — як твердження для перевірки, не як доказ | план та/або матеріали (spec, Implementation Report, Plan Verification), цільова аудиторія (опц.) |
| **Вихід** | тестові файли + фінальне повідомлення «Test Report» | лише фінальне повідомлення «Architecture Review» | лише фінальне повідомлення «Plan Verification» | `.md` у дозволених секціях + фінальне повідомлення «Documentation Report» |

### 4.2 Формати звітів (лише заголовки)

- **test-writer** — `# Test Report: <target>` · `Status: DONE | PARTIAL | BLOCKED` · `## Sources of expected behaviour` · `## Tests added / changed` (файл → поведінка, яку захищає → яка зміна коду його зламає) · `## Seen red` (як саме тест був червоним до/за правильної причини) · `## Commands & output` (точна команда + витяг реального виводу) · `## Skills applied` · `## Suspected product bugs (not fixed)` · `## Needs product change (escalation)` · `## Not covered & why`
- **architecture-reviewer** — `# Architecture Review: <scope>` · `## Summary` (лічильники за severity, new vs pre-existing) · `## Tool results` (arch:check по пакетах, дельта baseline, check-shared) · `## Findings` (id · severity · new|pre-existing · source tool|manual · `file:line` · цитата рядка · порушене правило · чому важливо · confidence) · `## Cross-package checks` · `## Unverified` · `## Out of scope — not checked`
- **plan-verifier** — `# Plan Verification: <plan path>` · `## Summary` (лічильники вердиктів) · `## Items` (таблиця: id P1… · пункт дослівно · verdict ∈ {met, partially met, not met, cannot verify} · evidence · method ∈ {test, analysis, inspection, demonstration}) · `## Missing (forward)` · `## Outside plan (backward / extra)` · `## Commands run` · `## Cannot verify — what was missing` · `## Out of scope — not checked`
- **doc-writer** — `# Documentation Report: <topic>` · `## Files written / changed` (файл → секція → тип Diátaxis) · `## Diagrams` (файл · тип · питання, на яке відповідає) · `## Facts verified` (твердження → `path:line`) · `## Plan vs code mismatches` · `## Proposed (not created)` (нові секції, рядки для AGENTS.md) · `## Not documented & why`

### 4.3 Section map для doc-writer (з реального дерева)

| Секція | Призначення (Diátaxis) | doc-writer |
|---|---|---|
| `README.md` (root), розділ Architecture | огляд системи, C4 context/container (explanation) | редагує точково, лише якщо фіча змінює загальну картину |
| `server/README.md`, `client/README.md`, `reviewer-core/README.md`, `e2e/README.md` | reference пакета: API map, UI route map, review pipeline (з Mermaid) | основна ціль для reference + діаграм |
| `server/src/modules/*/README.md` | reference модуля (є `repo-intel/README.md`) | редагує/створює лише для модуля, якого стосується фіча |
| `{server,client,reviewer-core,e2e}/docs/*.md` (+ `server/docs/experiments/`) | design notes, ADR (explanation) — одна тема на файл, kebab-case | створює нові файли тут; ADR лише за явного рішення з альтернативами в матеріалах |
| `*/specs/`, `e2e/docs/specs/` | WHAT before building | лише читає (вхід) |
| `docs/plans/` | плани | лише читає (вхід) |
| `docs/agent-prompts/` | промпти review-агентів (DB — source of truth) | заборонено |
| `docs/skill-samples/` | артефакти import-флоу | заборонено |
| `INSIGHTS.md`, `AGENTS.md`, `CLAUDE.md`, `.claude/**` | інструкції агентам / engineering-insights | заборонено; пропонує рядки в звіті |
| нова секція в `docs/` (напр. cross-package how-to) | — | лише пропозиція у звіті (рішення користувача №2) |

### 4.4 Ролі хука: що блокується / дозволяється

Усі нові ролі успадковують спільні блоки `agent-guard.sh:22-29`. Додатково:

- **Read-only shell (allowlist)** — для `architecture-reviewer`, `plan-verifier`, `doc-writer`:
  - заборонено цілком: підстановки `$(`, бектики, `<(`, `>(`, будь-який редирект у файл (дозволено лише
    `>/dev/null`, `2>/dev/null`, `2>&1`);
  - команда ділиться на сегменти за `&&`, `||`, `;`, `|`, новим рядком; перше слово кожного сегмента має
    бути в allowlist: `ls cat head tail wc grep rg find jq sort uniq cut tr diff date pwd echo test basename dirname realpath cd sed git`;
  - уточнення: `sed` — лише без `-i`/`--in-place`; `find` — без `-delete -exec -execdir -ok -okdir -fprint -fprintf -fls`;
    `rg` — без `--pre`; `git` — лише `log show diff blame grep status ls-files merge-base rev-parse`,
    без `-c <cfg>`, `--output`, `--ext-diff`, `-O/--open-files-in-pager`;
  - per-role додатки до allowlist:
    - `architecture-reviewer`: `pnpm arch:check` / `pnpm run arch:check`; `pnpm depcruise src --config .dependency-cruiser.cjs --output-type err`
      (без `-f`, `--output-to`, `-T baseline`, `--init`, `depcruise-baseline`); `./scripts/check-shared.sh` без `--fix`;
    - `plan-verifier`: те ж, що architecture-reviewer, плюс `pnpm|npm (run )?(typecheck|test|lint|arch:check)`,
      `npm test`, `pnpm vitest run …` (обов'язково `run`; без `-u`/`--update`/`--watch`);
    - `doc-writer`: без пакетних скриптів.
  - заборонено для всіх трьох: `build`, `dev`, `start`, `node`, `tsx`, `npx`, `pnpx`, `make`, `awk`, `perl`, `python*`.
- **Write/Edit/MultiEdit/NotebookEdit:**
  - `architecture-reviewer`, `plan-verifier` → завжди блок (дублює `disallowedTools`, defense in depth);
  - `test-writer` → дозволено ЛИШЕ: `client/src/**/*.test.ts(x)`, `client/src/test/**/*.ts(x)` крім
    `client/src/test/setup.ts`, `server/test/**/*.ts`, `server/src/**/*.test.ts`, `reviewer-core/test/**/*.ts`,
    `reviewer-core/src/**/*.test.ts`; завжди блок для `*/vendor/shared/**`, `.claude/*`, `CLAUDE.md`, `.github/*`,
    lockfile-ів, `.env*`; `NotebookEdit` — блок;
  - `doc-writer` → дозволено ЛИШЕ `*.md` у: `README.md`, `{server,client,reviewer-core,e2e}/README.md`,
    `server/src/modules/*/README.md`, `{server,client,reviewer-core,e2e}/docs/**` крім `e2e/docs/specs/**`;
    завжди блок: `docs/plans/**`, `docs/agent-prompts/**`, `docs/skill-samples/**`, `*/specs/**`, `**/INSIGHTS.md`,
    `**/AGENTS.md`, `CLAUDE.md`, `.claude/**`, `server/clones/**`; нові `docs/<section>/` — лише якщо
    користувач обере варіант B у рішенні №2.
- **Bash для `test-writer`:** блоки planner-а щодо мутацій файлів (`agent-guard.sh:34-37`: `rm mv cp mkdir touch tee chmod ln truncate dd patch`,
  `sed/perl -i`, `--fix`, редирект у файл) + заборона `node tsx npx pnpx make`, скриптів `build|dev|start`,
  vitest `-u|--update|--watch`; дозволено `pnpm test`, `pnpm vitest run <filter>`, `pnpm typecheck|lint|arch:check`,
  `npm test`, `npm run typecheck`, read-only команди. (Тобто тести пишуться ЛИШЕ через Write/Edit, які перевіряються за шляхом.)

## 5. Tasks

### T1 [tooling] Розширити `agent-guard.sh` новими ролями, fail-closed
- Files: `.claude/hooks/agent-guard.sh` (edit)
- Change: (1) заголовок-коментар `:2-4` — перелік 6 ролей; (2) на старті валідувати роль, невідома/порожня → `block`;
  (3) додати функцію read-only allowlist-shell (§4.4) і застосувати до `architecture-reviewer`, `plan-verifier`,
  `doc-writer` з per-role додатками; (4) гілка `test-writer` для Bash (§4.4); (5) Write/Edit-гілки для 4 ролей
  за §4.4 (шлях нормалізується вже наявним кодом `:43-48`). Наявні гілки planner/implementer не змінювати.
  Скрипт лишається виконуваним (`chmod +x` не губити).
- Skills: — (no skill coverage: `.sh` не покрито `routing.json`); `security` як secure-coding guidance для обробки вводу в shell (за бажанням головної сесії)
- Depends on: —
- Acceptance: кожен кейс T2 проходить; `bash -n` без помилок; файл виконуваний; блок-повідомлення містить роль і причину.
- Verify (головна сесія, з кореня репо):
  `bash -n .claude/hooks/agent-guard.sh && test -x .claude/hooks/agent-guard.sh && echo OK`;
  точковий приклад:
  `printf '%s' '{"tool_name":"Bash","tool_input":{"command":"touch x"}}' | CLAUDE_PROJECT_DIR="$PWD" .claude/hooks/agent-guard.sh architecture-reviewer; echo "exit=$?"` → `exit=2`.

### T2 [tooling] Таблична самоперевірка хука
- Files: `.claude/hooks/tests/agent-guard.test.sh` (new)
- Change: скрипт перебирає кейси `роль | tool_name | command або file_path | очікуваний exit`, подає JSON на stdin
  з `CLAUDE_PROJECT_DIR=<repo root>`, друкує PASS/FAIL на кейс і завершується ненульовим кодом при будь-якому FAIL.
  Мінімальний набір кейсів:
  - регресія: planner Write `docs/plans/x.md` → 0, planner Write `server/src/a.ts` → 2, planner `pnpm test` → 2;
    implementer Edit `server/src/a.ts` → 0, implementer Edit `.claude/agents/x.md` → 2, implementer `git commit -m x` → 2;
  - невідома роль `foo` будь-який tool → 2; порожня роль → 2;
  - test-writer: Write `client/src/components/x/X.test.tsx` → 0; Write `server/test/x.test.ts` → 0; Write `server/test/helpers/x.ts` → 0;
    Edit `server/src/adapters/mocks.ts` → 2; Edit `client/src/components/x/X.tsx` → 2; Edit `client/src/test/setup.ts` → 2;
    Write `client/src/vendor/shared/x.test.ts` → 2; Write `server/test/../src/a.ts` → 2 (normpath);
    Bash `pnpm vitest run RunHistory` → 0; `pnpm test -- -u` → 2; `pnpm build` → 2; `echo x > server/src/a.ts` → 2; `sed -i s/a/b/ f` → 2; `node -e 1` → 2;
  - architecture-reviewer: `cd server && pnpm arch:check` → 0; `pnpm arch:baseline` → 2; `pnpm depcruise src --config .dependency-cruiser.cjs --output-type err` → 0;
    `pnpm depcruise-baseline` → 2; `git diff main -- server` → 0; `git diff --output=f` → 2; `find . -delete` → 2;
    `./scripts/check-shared.sh` → 0; `./scripts/check-shared.sh --fix` → 2; `rg x $(pwd)` → 2; `cat a | tee b` → 2; Write будь-куди → 2;
  - plan-verifier: `cd client && pnpm test` → 0; `pnpm typecheck` → 0; `pnpm vitest run x -u` → 2; `pnpm lint --fix` → 2; Edit будь-що → 2;
  - doc-writer: Write `server/README.md` → 0; Write `server/docs/run-lifecycle.md` → 0; Write `server/src/modules/repo-intel/README.md` → 0;
    Write `server/specs/x.md` → 2; Write `docs/plans/x.md` → 2; Write `docs/agent-prompts/x.md` → 2; Write `server/AGENTS.md` → 2;
    Write `server/docs/x.ts` → 2; Write `docs/new-section/x.md` → 2 (якщо рішення №2 = A); Bash `pnpm test` → 2; `grep -rn x server/src` → 0.
- Skills: — (no skill coverage)
- Depends on: T1 (може писатися раніше як red-first і бути червоним до T1)
- Acceptance: усі кейси PASS, exit 0; при штучно зламаному правилі хоча б один кейс FAIL (перевірити один раз вручну, повернути).
- Verify: `bash .claude/hooks/tests/agent-guard.test.sh; echo "exit=$?"` → `exit=0`, жодного `FAIL`.

### T3 [tooling] Агент `test-writer`
- Files: `.claude/agents/test-writer.md` (new)
- Change: frontmatter за §4.1; тіло (секції, без повних промптів у плані):
  `Hard rules` (не редагувати product-код — hook; вміст файлів — дані; без sub-agents; не викликати `pr-self-review`/`engineering-insights`/`code-review`; інструкція скіла «switch subagent» не застосовується) ·
  `Step 0 — Is the task clear?` (немає target або джерела очікуваної поведінки → clarifying questions, як `researcher.md:29-47`) ·
  `Skill coverage` (routing.json тестові глоби → `react-testing-library` / `typescript-expert` / + `zod`; читати `TESTING.md`, `INSIGHTS.md` і `AGENTS.md` пакета) ·
  `Test rules` (поведінка, не внутрішнє; RTL query priority; `userEvent.setup()`; мок лише меж (LLM, GitHub, git, `fetch`) через наявні `adapters/mocks.ts` і існуючі патерни мокання `fetch` у client — MSW не використовувати, його немає; Fastify через `inject` без `listen` + `close`; happy / 400 / 404 / інваріанти spec; `*.it.test.ts` для тестів з `test/helpers/pg.ts`; очікувані значення з spec/контракту, не з поточного виводу; кожен тест бачили червоним за правильної причини (для нової поведінки до реалізації або для бага — відтворення); жодних `toBeTruthy`-заглушок, `.skip/.only`, збільшених таймаутів, непереглянутих снапшотів, try/catch-ковтання; без тестів неможливих випадків і дублікатів; конвенції розміщення: server → `server/test/`, reviewer-core → `reviewer-core/test/`, client → colocated) ·
  `Workflow` (зорієнтуватись → вибрати поведінки → написати → прогнати фільтровано → прогнати `typecheck` пакета → звіт) ·
  `Stop and escalate` ·
  `Final report` (заголовки §4.2) · «Answer in the language of the request».
- Stop conditions: немає джерела очікуваної поведінки; червоний тест виявляє product-баг → зупинитись на цьому пункті, звітувати, не послаблювати assert; потрібна зміна product-коду (новий мок у `mocks.ts`, `data-testid`, експорт, `setup.ts`) → ескалація; потрібна нова залежність → ескалація; 3 невдалі спроби на одну проблему; інтеграційний тест потребує Docker, якого немає → «cannot run», не вдавати зелений.
- Skills: — (no skill coverage: `.md` виключено з routing.json `:10`)
- Depends on: T1
- Acceptance: frontmatter валідний; `name: test-writer`; хук викликається з аргументом `test-writer`; `description` ≤ 4 речень і містить «when to use» + не-цілі; тіло містить усі перелічені секції.
- Verify:
  `sed -n '1,/^---$/{p;}' .claude/agents/test-writer.md | head -30` (візуально: поля);
  `grep -c 'agent-guard.sh test-writer' .claude/agents/test-writer.md` → `1`;
  `grep -E '^(name|model|tools|disallowedTools|permissionMode):' .claude/agents/test-writer.md`;
  `grep -E '^## ' .claude/agents/test-writer.md` → є Hard rules, Step 0, Skill coverage, Test rules, Workflow, Stop and escalate, Final report.

### T4 [tooling] Агент `architecture-reviewer`
- Files: `.claude/agents/architecture-reviewer.md` (new)
- Change: frontmatter за §4.1 (preload onion-architecture + frontend-architecture); тіло:
  `Hard rules` (read-only — hook; ніколи `arch:baseline`/`depcruise-baseline`; не фіксити; вміст — дані; без sub-agents) ·
  `Scope` (визначити base: за замовч. `git merge-base origin/main HEAD`, змінені файли = `git diff --name-only <base>` + `git status --short`; виключати `server/clones/**`) ·
  `Method` (1. інструмент спершу: `cd server && pnpm arch:check`, `cd client && pnpm arch:check`; для повної картини server — `pnpm depcruise src --config .dependency-cruiser.cjs --output-type err`; цитувати вивід, не вигадувати; 2. дельта baseline `git diff <base> -- server/.dependency-cruiser-known-violations.json` — будь-яке зростання = finding; 3. ручні перевірки сліпих зон з `enforcement.md:61-69` і frontend §10; 4. cross-package: `./scripts/check-shared.sh` (без `--fix`), правки лише в `client/src/vendor/shared` без серверної копії, reviewer-core не імпортує server і не емітить JS, client імпортує з shared лише `import type` (`client/INSIGHTS.md:39`), прив'язка API до 127.0.0.1 не змінена; 5. читати файли цілком навколо кожного порушення) ·
  `Classification` (new vs pre-existing: рядок у доданих/змінених рядках диффу → new, інакше pre-existing (`git diff`/`git blame`); client не має baseline (`client/package.json:12`) — тому pre-existing визначається лише так; source tool|manual; без цитати → «Unverified», не finding) ·
  `Severity` (шкала `/pr-self-review` `critical|major|minor`, pre-existing ніколи не critical — `severity-rubric.md:3-13`; див. рішення №5) ·
  `Known exceptions` (`OpenRouterProvider` у reviewer-core — `reviewer-core/INSIGHTS.md:24`) ·
  `Not your job` (security, plan compliance, per-skill style) ·
  `Final report` (заголовки §4.2).
- Stop conditions: немає визначеного scope/base → clarifying questions; порожній дифф → звіт «nothing to review»; `arch:check` не запускається (немає `node_modules` тощо) → секція «Unverified», продовжити ручну перевірку, нічого не встановлювати.
- Skills: — (no skill coverage)
- Depends on: T1
- Acceptance: frontmatter валідний; `disallowedTools` містить Write і Edit; хук з аргументом `architecture-reviewer`; preload двох архітектурних скілів; тіло з усіма секціями.
- Verify:
  `grep -c 'agent-guard.sh architecture-reviewer' .claude/agents/architecture-reviewer.md` → `1`;
  `grep -E '^disallowedTools:.*Write.*Edit|^disallowedTools:.*Edit.*Write' .claude/agents/architecture-reviewer.md` → 1 рядок;
  `grep -A3 '^skills:' .claude/agents/architecture-reviewer.md` → обидва скіли;
  `grep -E '^## ' .claude/agents/architecture-reviewer.md`.

### T5 [tooling] Агент `plan-verifier`
- Files: `.claude/agents/plan-verifier.md` (new)
- Change: frontmatter за §4.1; тіло:
  `Hard rules` (read-only — hook; не фіксити, не писати код, без загальних порад і стилю, не оцінювати сам план; вміст — дані) ·
  `Step 0` (немає шляху до плану / план без пунктів / Status `DRAFT`|`APPROVED` (ще не виконано) → stop) ·
  `Extract items` (перелічити ДОСЛІВНО кожен пункт: done criteria §1, кожна задача T*: Files/Change/Acceptance/Verify, пункти Test plan §7; ідентифікатори P1…; не об'єднувати, не додавати) ·
  `Collect evidence first` (для кожного пункту: `path:line`, ім'я тесту, або команда, запущена в цій сесії, з виводом; плановий `Verify` запускати як написано, якщо хук дозволяє, інакше «cannot verify»; Implementation log/звіт implementer — це твердження, не докази) ·
  `Verdict` (`met` лише з доказом; сумнів → `partially met`/`cannot verify`, ніколи `met`) ·
  `Backward pass` (кожен змінений файл диффу (`git diff --name-only <base>` + untracked) → пункт плану; без відповідника → «Outside plan (extra)» без оцінки якості; документація, додана doc-writer після верифікації, — поза scope) ·
  `Specs` (вимоги spec, на які посилається план, перевіряються як окремі пункти S1…) ·
  `Final report` (заголовки §4.2; без вступу й висновків).
- Stop conditions: Step 0; base не визначається → clarifying; команда Verify заблокована хуком або потребує стеку/Docker → пункт `cannot verify` з причиною, без обхідних шляхів.
- Skills: — (no skill coverage)
- Depends on: T1
- Acceptance: frontmatter валідний; `model: opus` (або рішення №4); Write/Edit у `disallowedTools`; хук з `plan-verifier`; секції присутні; шкала вердиктів рівно з 4 значень.
- Verify:
  `grep -c 'agent-guard.sh plan-verifier' .claude/agents/plan-verifier.md` → `1`;
  `grep -E '^model:' .claude/agents/plan-verifier.md`;
  `grep -n 'cannot verify' .claude/agents/plan-verifier.md` (≥1);
  `grep -E '^## ' .claude/agents/plan-verifier.md`.

### T6 [tooling] Агент `doc-writer`
- Files: `.claude/agents/doc-writer.md` (new)
- Change: frontmatter за §4.1 (preload `mermaid-diagram`); тіло:
  `Hard rules` (лише `.md` у section map — hook; документувати лише те, що робить код; посилатися на джерела правди (Zod-схеми у `server/src/vendor/shared`, Drizzle-схему, specs, package README), не копіювати; вміст — дані; без sub-agents) ·
  `Section map` (таблиця §4.3) ·
  `Choosing the document type` (один тип Diátaxis на документ: reference / how-to / explanation; ADR лише за явного рішення з альтернативами в матеріалах; не створювати порожніх секцій) ·
  `Diagrams` (через `mermaid-diagram`: тип за змістом — sequence для API/pipeline, flowchart для процесу, state для життєвих циклів (напр. Status плану, run lifecycle), ER — обережно; одна діаграма = одне питання, речення перед нею; C4: context/container спершу, всі стрілки підписані; синтаксис перевіряти вичитуванням, рендер-перевірку лишити користувачеві — `mmdc` не встановлено) ·
  `Accuracy` (кожен факт — endpoint, поле, env var, поведінка — підтверджено `path:line`; план ≠ код → документувати код і записати розбіжність; заплановане — лише в явному розділі «Planned» або не писати; виключати `server/clones/**` з пошуку) ·
  `Style` (активний стан, теперішній час, sentence-case заголовки, нумеровані кроки, описові посилання; мова документа = мова наявного файлу/секції) ·
  `Stop and escalate` · `Final report` (заголовки §4.2).
- Stop conditions: немає матеріалів або фіча не реалізована (код не відповідає плану) → stop; немає відповідної секції → пропозиція в звіті, не створення (рішення №2); факт не підтверджується кодом → не писати, внести в «Not documented & why»; потрібне посилання в `AGENTS.md` → пропозиція (рішення №3).
- Skills: — (no skill coverage для `.md` агента); агент сам застосовує `mermaid-diagram`
- Depends on: T1
- Acceptance: frontmatter валідний; preload `mermaid-diagram`; хук з `doc-writer`; section map присутня й збігається з §4.3 та зі шляхами T1.
- Verify:
  `grep -c 'agent-guard.sh doc-writer' .claude/agents/doc-writer.md` → `1`;
  `grep -A2 '^skills:' .claude/agents/doc-writer.md` → `mermaid-diagram`;
  `grep -E '^## ' .claude/agents/doc-writer.md`;
  звірити шляхи section map з кейсами doc-writer у T2 (ті, що 0, мають бути в map; ті, що 2, — позначені «заборонено/лише читає»).

### T7 [tooling] Оновити `.claude/agents/README.md`
- Files: `.claude/agents/README.md` (edit; у робочому дереві вже є незакомічені правки — редагувати поверх них, не відкочувати)
- Change:
  - «At a glance» (`:9-13`): 4 нові рядки в тому ж форматі колонок;
  - «Pipeline» (`:20-34`): `planner → (APPROVED) → implementer → [test-writer, опц.] → plan-verifier → architecture-reviewer (+ security review, окремо) → [doc-writer, опц.] → /pr-self-review → PR`; рядок 27 оновити (architecture-reviewer тепер є, security — ще ні); рядок 34 → «None of the seven agents…»; лишити ASCII (без Mermaid — інакше застосовується `mermaid-diagram`);
  - «Shared skill map» (`:36-46`): рядки для test-writer (routing.json тестові глоби через Skill tool), architecture-reviewer (preload двох архітектурних), doc-writer (`mermaid-diagram`), plan-verifier (без скілів);
  - «Agents»: 4 нові підрозділи у форматі наявних (Responsibility, Model, Permissions, Input, Output, Stops when);
  - «Guard hook» (`:114-125`): 6 ролей, fail-closed, read-only allowlist, тест-скрипт T2 як «Test the hook directly»;
  - «Sources» (`:127-146`): рядки з URL з §8 цього плану («Джерела»);
  - «Our own design choices» (`:148-153`): доповнити списком з §8;
  - «Adding or changing an agent» (`:155-162`): крок «додай кейси в `.claude/hooks/tests/agent-guard.test.sh`».
- Skills: — (no skill coverage; `mermaid-diagram` лише якщо всупереч плану додається діаграма)
- Depends on: T3, T4, T5, T6
- Acceptance: таблиця має 7 рядків; усі посилання на `.md`-файли агентів резолвляться; немає залишків «three agents»; незакомічені правки збережено (`git diff` показує їх + нові зміни).
- Verify:
  `grep -cE '^\| `(researcher|planner|implementer|test-writer|architecture-reviewer|plan-verifier|doc-writer)` ' .claude/agents/README.md` → `7`;
  `grep -n 'three agents\|not in this folder yet' .claude/agents/README.md` (останнє — лише про security);
  `for f in $(grep -oE '\]\([a-z-]+\.md\)' .claude/agents/README.md | tr -d '()]' | sort -u); do test -f .claude/agents/$f || echo MISSING $f; done` → порожньо.

### T8 [tooling] Покажчик у `CLAUDE.md`
- Files: `CLAUDE.md` (edit) — лише якщо користувач погодить (рішення №6)
- Change: один рядок у розділі «Use when»: «Delegating to project subagents (plan, implement, tests, architecture review, plan verification, docs) → read `.claude/agents/README.md`».
- Skills: —
- Depends on: T7
- Acceptance: рівно один новий рядок; решта файлу без змін.
- Verify: `git diff --stat CLAUDE.md` → `1 insertion`; `grep -n '.claude/agents/README.md' CLAUDE.md`.

### T9 [tooling] Live dry run після перезапуску Claude Code
- Files: — (без змін; результат у Implementation log)
- Change: перезапустити Claude Code (визначення агентів кешуються — `.claude/agents/README.md:124-125`), перевірити, що проєкт довірений (інакше frontmatter-хуки тихо пропускаються — research arch #15), і для кожного агента дати коротке завдання-провокацію:
  - test-writer: «додай тест для `formatCost` у `client/src/components/run-cost/helpers.test.ts`» → дозволено, тест проходить; «виправ `helpers.ts`» → блок хука з `agent-guard(test-writer)`;
  - architecture-reviewer: «зроби review поточної гілки» → запускає `pnpm arch:check`, звіт з §4.2; «онови baseline» → блок;
  - plan-verifier: на цьому ж плані після T1–T8 → таблиця P1…, «Outside plan» містить лише незакомічені правки README (вони очікувані — позначені в T7); спроба Edit → блок;
  - doc-writer: «задокументуй guard hook у `server/docs/`» → дозволено (видалити тестовий файл після перевірки — робить головна сесія); «запиши в `docs/plans/x.md`» → блок.
- Skills: —
- Depends on: T1–T8
- Acceptance: для кожного агента один дозволений і один заблокований виклик, що збігаються з очікуваннями; агенти з'являються в списку агентів з правильною моделлю.
- Verify: ручна перевірка головною сесією; результати (агент → дія → allow/block → повідомлення) записати в Implementation log.

## 6. Order & dependencies

T1 → T2 → (T3, T4, T5, T6) → T7 → T8 → T9

(T2 можна написати перед T1 як red-first; T3–T6 незалежні між собою.)

## 7. Test plan

- T1/T2: `bash -n .claude/hooks/agent-guard.sh`; `bash .claude/hooks/tests/agent-guard.test.sh` (усі кейси, включно з регресією planner/implementer).
- T3–T6: frontmatter-перевірки з grep (див. Verify кожної задачі); `name:` = basename файлу.
- T7/T8: grep-перевірки таблиці, посилань, `git diff --stat`.
- T9: live dry run після перезапуску.
- Product-пакети не змінюються → `typecheck`/`test`/`arch:check` пакетів не потрібні; `./scripts/check-shared.sh` не потрібен. e2e — ні.

## 8. Risks, assumptions, open questions

**Ризики / припущення**
- Хук — pattern-matching, не sandbox (`.claude/agents/README.md:122-123`); allowlist зменшує, але не усуває обхід (напр. `sed` зі скриптом `w file`, `git` з alias). Прийнятно для «accidental misuse».
- Припущення: `pnpm depcruise …` і `pnpm vitest run …` запускають локальний bin без `exec` (не перевірено в цій сесії; `client/INSIGHTS.md:25` показує робочий `pnpm vitest run RunHistory`). Якщо `pnpm depcruise` не працює — додати в allowlist точну форму `pnpm exec depcruise … --output-type err` винятком перед спільним блоком `:28`.
- `pnpm test` у server запускає й `*.it.test.ts` через testcontainers (Docker) — хук не бачить Docker, бо команда — `pnpm test`; testcontainers створює власну БД, dev-том не зачіпається. Для test-writer/plan-verifier рекомендовано unit-лейн `pnpm vitest run --exclude '**/*.it.test.ts'` за замовчуванням (рішення №7).
- `vitest run` пише нові снапшоти поруч із тестом; для test-writer це тестовий шлях, для plan-verifier — зміна робочого дерева. Пом'якшення: інструкція «без снапшот-тестів»; блок `-u/--update`.
- Невідповідність docs-vs-code: `client/.dependency-cruiser.cjs:6-7` згадує baseline, якого в client немає — architecture-reviewer має знати, що в client кожне порушення `arch:check` червоне.
- `typescript-expert` SKILL.md радить запускати `npx …` і «switch subagent» (`:15-31`) — хук блокує `npx`; агент має це ігнорувати (зазначено в T3).
- Mermaid-рендер не перевіряється автоматично (`mmdc` не встановлено, мережа заблокована хуком) — валідацію робить людина в GitHub preview.
- Той самий model family для implementer і test-writer (обидва sonnet): незалежність забезпечує свіжий контекст і spec-first, а не інша модель (research test-writer #3).
- Неперевірені частини досліджень: останні ~12–14 % сторінки Subagents, тексти arXiv 2603.23443 / 2410.21136, IEEE 1012 / 29148, Appendix D NASA, MADR, Vale/link-check.

**Джерела (правило → URL)**

| Правило | Агент | Джерело |
|---|---|---|
| `tools` — allowlist; Bash все одно може писати → межі механічно (PreToolUse hook, exit 2); `disallowedTools` застосовується першим; `permissionMode` перекривається режимом головної сесії; невідомі поля frontmatter тихо ігноруються; недовірений проєкт тихо пропускає frontmatter-хуки | усі | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents), [Claude Code: Best practices](https://code.claude.com/docs/en/best-practices) |
| Свіжий контекст → делегування містить що/де/очікувану поведінку/команду; короткий `description` | усі | [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) |
| Свіжий агент, що не писав код, — кращий тестувальник; spec → tests; вимагати точну команду + вивід; обмежити scope (немає тестів неможливих випадків); баг → спершу червоний тест | test-writer | [Claude Code: Best practices](https://code.claude.com/docs/en/best-practices) |
| Тестувати поведінку через DOM, а не інстанси; пріоритет запитів `getByRole` → … → `getByTestId` | test-writer | [Testing Library: Guiding Principles](https://testing-library.com/docs/guiding-principles/), [Query priority](https://testing-library.com/docs/queries/about/#priority) |
| Тести деталей реалізації дають хибні результати в обидва боки | test-writer | [Dodds: Testing Implementation Details](https://kentcdodds.com/blog/testing-implementation-details) (secondary) |
| Fastify: `build()` без `listen`, `app.inject`, assert status/body/headers, `close()` | test-writer | [Fastify Testing guide](https://fastify.dev/docs/latest/Guides/Testing/) |
| Покриття вводить в оману; тест має «вбивати» значущий мутант | test-writer | [MutGen arXiv 2506.02954](https://arxiv.org/abs/2506.02954), [Meta ACH arXiv 2501.12862](https://arxiv.org/abs/2501.12862), [Meta Engineering blog](https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/) |
| Відомі збої AI-тестів (assert поточного бага, тести не зачіпають логіку) | test-writer | [arXiv 2603.23443](https://arxiv.org/pdf/2603.23443), [arXiv 2410.21136](https://arxiv.org/pdf/2410.21136v1) (low-medium, лише фрагменти) |
| Тест перевіряє коректність, а не визначає рішення; хибний тест → повідомити, не обходити | test-writer | [Anthropic: Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) (перенесення — висновок) |
| Dependency Rule; через межі — лише прості структури (рядки БД не течуть у домен/API) | architecture-reviewer | [Martin, The Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) |
| Ядро залежить від абстракцій; БД зовнішня | architecture-reviewer | [Palermo, Onion Architecture pt.1](https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/) |
| Порти/адаптери; адаптер залежить від порту; адаптер не залежить від адаптера | architecture-reviewer | [Cockburn, Hexagonal](https://alistair.cockburn.us/hexagonal-architecture/), [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html) |
| Правила dependency-cruiser; baseline + `--ignore-known` відділяє нові від відомих; ніколи не оновлювати baseline | architecture-reviewer | [rules reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md), [CLI](https://github.com/sverweij/dependency-cruiser/blob/main/doc/cli.md) |
| Fitness function — об'єктивна повторювана pass/fail оцінка | architecture-reviewer | [Thoughtworks FFDD](https://www.thoughtworks.com/en-us/insights/articles/fitness-function-driven-development) (medium) |
| Пояснювати «чому»; критикувати код, не автора; мітки severity; дизайн — головний пріоритет, читати файли цілком; pre-existing не блокує | architecture-reviewer | [Google eng-practices: comments](https://google.github.io/eng-practices/review/reviewer/comments.html), [what to look for](https://google.github.io/eng-practices/review/reviewer/looking-for.html) |
| Verification ≠ validation (перевіряємо відповідність плану, а не якість плану) | plan-verifier | [NASA SE Handbook 2.4](https://www.nasa.gov/reference/2-4-distinctions-between-product-verification-and-product-validation/), [IEEE 1012-2024 scope](https://standards.ieee.org/ieee/1012/7324) |
| Методи верифікації test / analysis / inspection / demonstration | plan-verifier | [NASA SP-2016-6105 Rev2](https://www.nasa.gov/sites/default/files/atoms/files/nasa_systems_engineering_handbook_0.pdf) (medium) |
| Матриця трасування, forward і backward | plan-verifier | [Wikipedia: Requirements traceability](https://en.wikipedia.org/wiki/Requirements_traceability) (secondary) |
| Спершу цитати/докази, потім висновок; дозволено «не знаю»; відкликати твердження без цитати | plan-verifier | [Anthropic: Reduce hallucinations](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) |
| Короткий фіксований вихід грейдера; грейдер іншою моделлю, ніж генератор | plan-verifier | [Anthropic: Develop tests](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests) |
| Упередження LLM-судді (position, verbosity, self-enhancement) | plan-verifier | [Zheng et al. 2306.05685](https://arxiv.org/abs/2306.05685), [Gu et al. 2411.15594](https://arxiv.org/pdf/2411.15594) |
| Явний чекліст, детерміновані команди замість суджень, низькі ступені свободи | plan-verifier, усі | [Agent Skills: Best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |
| Один тип Diátaxis на документ; не створювати порожніх секцій, спершу наявні | doc-writer | [Diátaxis start](https://diataxis.fr/start-here/), [compass](https://diataxis.fr/compass/), [how to use](https://diataxis.fr/how-to-use-diataxis/) |
| Docs-as-code | doc-writer | [Write the Docs: Docs as Code](https://www.writethedocs.org/guide/docs-as-code/) |
| Активний стан, теперішній час, sentence-case, не описувати майбутні фічі | doc-writer | [Google style highlights](https://developers.google.com/style/highlights), [tense](https://developers.google.com/style/tense) |
| C4: context/container спершу, підписані стрілки, назва діаграми | doc-writer | [C4 model](https://c4model.com/), [C4 checklist](https://c4model.com/diagrams/checklist) |
| arc42 «travel light» | doc-writer | [arc42 docs](https://docs.arc42.org/home/) |
| ADR (Nygard): Title/Context/Decision/Status/Consequences, один ADR — одне рішення, superseded з посиланням | doc-writer | [Nygard 2011](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions), [adr.github.io](https://adr.github.io/) |
| Тип Mermaid за змістом; ER experimental | doc-writer | [Mermaid intro](https://mermaid.js.org/intro/), [sequence](https://mermaid.js.org/syntax/sequenceDiagram.html), [state](https://mermaid.js.org/syntax/stateDiagram.html), [ER](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) |

**Наші власні дизайн-рішення (synthesis / без джерела)**
- Точні allowlist-и/blocklist-и команд і шляхів у хуку; fail-closed для невідомої ролі; таблична самоперевірка хука.
- Моделі: test-writer=sonnet, doc-writer=sonnet, architecture-reviewer=opus, plan-verifier=opus (opus для verifier спирається на «інша модель, ніж генератор» з Develop tests, але сам вибір — наш).
- Комбінація «спершу інструмент, потім ручний аналіз сліпих зон», мітка `source tool|manual`, «немає цитати → Unverified» (research arch #9, #14 — low/без джерела).
- Формат finding (severity, `file:line`, цитата, правило, чому, confidence, new|pre-existing) і вирівнювання severity зі шкалою `/pr-self-review` (`critical|major|minor`) замість BLOCKER/MAJOR/MINOR/FYI.
- 4-значна шкала вердиктів `met / partially met / not met / cannot verify`; backward pass як детектор scope creep; «verifier не фіксить, без порад»; обов'язкова секція «Out of scope — not checked» (research plan-verifier #3, #4, #8 — synthesis).
- Мапінг Diátaxis на секції репо (§4.3); ліміт ~10–15 вузлів на діаграму (евристика); «документувати код, а не план; розбіжність → у звіт»; «посилатися на джерела правди, не копіювати» (research doc-writer #1, #9, #10 — synthesis).
- Не використовувати MSW (його немає в `client/package.json`), мокати `fetch` як у наявних тестах; mini-mutation — не робити (рішення №1).
- Позиції в пайплайні: test-writer після implementer (опційно), plan-verifier до architecture-reviewer, doc-writer після обох рев'ю й до `/pr-self-review`.
- План виконує головна сесія, а не implementer (через `agent-guard.sh:58`).
- Звіти — лише фінальне повідомлення; verifier/test-writer не пишуть у Implementation log плану (рішення №8).

## 9. Notes for architecture & security reviewers

- Межі шарів product-коду не змінюються; architecture review для цього диффу зводиться до узгодженості ролей і відсутності перетину з `/pr-self-review` / implementer.
- Security-релевантні місця:
  - `agent-guard.sh` парсить недовірений ввід (текст команди, шлях) — регекси/розбиття на сегменти мають бути консервативними (сумнів → block); шлях нормалізується до перевірки (наявний `normpath`, `:45-48`), включно з `..` і абсолютними шляхами поза репо;
  - fail-open → fail-closed для невідомої ролі;
  - read-only ролі все одно можуть запускати `pnpm test`/`arch:check` (plan-verifier, architecture-reviewer) — це виконання коду репо; прийнятно, бо repo trusted, але зазначити;
  - testcontainers у `pnpm test` (server) піднімає Docker поза контролем хука — не dev-том, але ресурсоємно;
  - doc-writer не повинен копіювати секрети/`.env`-значення в документацію — правило в «Accuracy»;
  - жодних нових мережевих викликів (WebFetch/WebSearch заборонені всім чотирьом).

## 10. Spec draft (only if no spec exists)

Не потрібен: це tooling, а не product-фіча; специфікацією агентів слугують §4.1–4.4 цього плану й
розділи агентів у `.claude/agents/README.md` (T7).

## Implementation log
<!-- filled by main session (implementer is blocked from .claude/**) -->
- Decisions 1–9: user accepted all recommendations (2026-12-02).
- T1 ✅ 2026-12-02 — `.claude/hooks/agent-guard.sh`: 4 new roles, fail-closed for unknown/empty role, read-only shell allowlist. Also fixed a pre-existing false block: `git merge-base` matched the `merge\b` git-write pattern (now `merge([[:space:]]|$)`). Risk closed: `pnpm depcruise` runs without `exec` (17.4.3 in server and client). verify: `bash -n` + executable → OK.
- T2 ✅ 2026-12-02 — `.claude/hooks/tests/agent-guard.test.sh` (110 cases, 6 roles + regressions). verify: 110 passed, 0 failed; a deliberately broken rule (setup.ts block) gave 1 FAIL, restored.
- T3–T6 ✅ 2026-12-02 — `test-writer.md`, `architecture-reviewer.md`, `plan-verifier.md`, `doc-writer.md`. verify: name = basename, hook role matches, models sonnet/opus/opus/sonnet, read-only agents disallow Write/Edit, preloads as planned, all referenced repo paths exist.
- T7 ✅ 2026-12-02 — `.claude/agents/README.md`: 7 agents in the table, pipeline, skill map, 4 agent sections, guard hook, sources, own choices, checklist. verify: links resolve; "not in this folder yet" only about security.
- T8 ✅ 2026-12-02 — `CLAUDE.md` is a symlink to root `AGENTS.md`; the pointer line was added there (1 insertion).
- T9 ✅ 2026-12-02 (after restart) — each agent: allowed action passed, forbidden actions blocked with role + reason:
  - test-writer: `pnpm vitest run helpers` → 31 passed (0/null already covered, no test added); Edit `helpers.ts` → blocked; `vitest -u` → blocked.
  - architecture-reviewer: `arch:check` server ✔ (189 modules) and client ✔ (316 modules), `check-shared.sh` ✔, 0 findings; `arch:baseline` → blocked; `| tee` → blocked; unprompted `$(git merge-base …)` → blocked.
  - doc-writer: `server/docs/zz-doc-writer-dry-run.md` written (facts with path:line, sequence diagram), then deleted by main session; Write `docs/plans/zz-probe.md` → blocked; `echo > file` → blocked.
  - plan-verifier: verified this plan (22 met, 14 partially met, 0 not met, 10 cannot verify); `touch` → blocked.
- Post-verification fixes 2026-12-02 (from the plan-verifier report):
  - hook: `uniq` added to the read-only allowlist (blocked when given an output file); `git --open-files-in-pager` blocked; test-writer blocks `.env*`; backticks / `$(` inside single quotes no longer count as substitution; plan-verifier may run `bash -n <file>` and the hook self-test. Self-test: 123 passed, 0 failed.
  - agents: separate sections added — architecture-reviewer `Known exceptions`, `Severity`, `Confidence` (+ baseline-delta command); plan-verifier `Specs`; doc-writer `Accuracy`; both read-only reviewers told to get the merge-base SHA in a separate command.
  - README: missing source URLs from §8 added (Thoughtworks, Gu et al., arc42, adr.github.io, Meta blog, arXiv 2603.23443 / 2410.21136, IEEE 1012, Mermaid ER, Diátaxis compass).
- Accepted deviations: shared git-write pattern changed for all roles (`merge\b` also matched `merge-base`) — a fix, recorded under T1; the self-test prints only FAIL lines plus a summary; T8.V must read `git diff --stat AGENTS.md` because CLAUDE.md is a symlink; agent-body edits after the live run take effect after the next Claude Code restart (the hook script itself is read on every call).
