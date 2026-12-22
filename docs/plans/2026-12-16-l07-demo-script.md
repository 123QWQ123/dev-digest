# L07 — сценарій демо-відео (Multi-Agent Review + Export to CI)

Порядок узято з плану L07 (домашка, п. 2) і фінального чекліста PDF (стор. 33):
мультиагентний запуск → живі статуси → групи й розбіжності → View trace → Export to CI wizard →
тестовий PR у demo-репо → GitHub Actions → червоний required check на CRITICAL → запис у CI Runs.
Тривалість — приблизно 10–12 хв. Очікування Actions (~1 хв) вирізати під час монтажу.

## Стенд і дані

- **Студія:** http://localhost:3010 (worktree `../devdigest-ci`, API 3011, БД `devdigest_ci`).
  - Код у цьому worktree збігається з `main` після мержу обох PR (#26 → `b2d77c0`, #27 → `b75effb`).
  - Тут є обидві фічі, а також інсталяція CI і два минулі CI-рани.
- **Агенти:** Security, Performance, Reliability Reviewer, усі на `deepseek/deepseek-v4-flash` (OpenRouter).
- **Demo-репо:** `123QWQ123/devdigest-ci-demo`. Це Express API (`src/server.ts`, `src/db.ts`, middleware).
  - Ruleset `main: DevDigest Review required` активний.
  - Секрет `OPENROUTER_API_KEY` уже доданий.
  - PR #1 `feat: rate-limit middleware for /api/public/*` відкритий.
- **Вартість** усього демо — менше $0.01. Один мультипрогін коштує ≈ $0.002, один CI-ран ≈ $0.0007.

## Підготовка (до запису)

1. **Імпортувати PR #1 demo-репо в студію.** Зараз з demo-репо не імпортовано жодного PR.
   - Без імпорту в CI Runs порожня колонка PR title (це поведінка за AC-36).
   - На PR #1 запускаємо мультиагентний рев'ю.
2. **Підготувати гілку `feat/diagnostics` у demo-репо, але PR не відкривати.** Додати файл `src/routes/diagnostics.ts` з
   явною command injection і підключити його в `server.ts`:
   ```ts
   import { exec } from "node:child_process";
   import type { Request, Response } from "express";

   export function ping(req: Request, res: Response) {
     const host = String(req.query.host ?? "");
     exec(`ping -c 1 ${host}`, (_err, stdout) => res.type("text").send(stdout));
   }
   ```
   ```ts
   // server.ts
   app.get("/api/diagnostics/ping", ping);
   ```
3. **Репетиція (обов'язково).** Відкрити тимчасовий PR з цієї гілки і переконатися, що Security Reviewer дає саме
   **CRITICAL**, а не WARNING. Потім закрити PR, гілку лишити.
   - Модель flash і промпт навмисно консервативні щодо CRITICAL.
   - Якщо модель дала WARNING, підсилити вразливість: додати SQL через конкатенацію в `db.ts` з `req.query`.
4. **Fail CI on.** Зараз у демо-репо manifest Security Reviewer має `ci_fail_on: warning`; таким він був у 2-му
   демо-рані. Для відео ставимо **critical** у кроці Configure майстра. Тоді червоний check буде саме через
   CRITICAL, як вимагає PDF.
5. **Перед записом:**
   - повне перезавантаження сторінки студії;
   - вкладки браузера: студія, demo-репо (PR), demo-репо (Actions);
   - закрити все зайве;
   - DevTools не потрібні.

### Стан підготовки (2026-12-17)
- **PR #1 імпортовано в студію.** Разом з ним підтягнулися install-PR #2 і #3.
- **Гілка `feat/diagnostics` запушена** (`15a21fb`).
- **Репетиція: PR #4, Actions run `50000239582`.** Security Reviewer дав **1 critical**: «Command Injection in
  /api/diagnostics/ping», `src/routes/diagnostics.ts:5-6`. Check червоний, PR `BLOCKED`. PR #4 закрито.
  - Під час репетиції `ci_fail_on` ще був `warning`. Перевірено лише, що модель дає саме CRITICAL.
- **Для запису:**
  - Новий PR з тієї ж гілки відкрити **без** слова «rehearsal» у назві й описі. На PR #4 модель його коментувала.
  - Ран репетиції `50000239582` видалено на GitHub, і в `ci_runs` його немає. Отже, у CI Runs під час запису
    з'явиться лише новий ран.

## Частина 1 — Multi-Agent Review (лабораторна, PDF стор. 17–18)

1. **Сторінка PR** (demo-репо, PR #1) → дропдаун **Pick agents to run**. Він замінив старий «один агент / всі».
   - Поставити галочки Security, Performance, Reliability.
   - Біля кожного агента — оцінка часу й вартості з минулих прогонів, внизу сума й підпис «parallel fan-out».
     Сказати: оцінка береться з історії `agent_runs`, без виклику моделі.
2. **Run multi-agent review (3)** → студія переходить на сторінку мультипрогону.
3. **Columns: живі статуси.**
   - Три колонки: queued → running → done, кожна оновлюється сама.
   - Сказати: агенти йдуть паралельно, тому загальний час ≈ найповільніший агент, а не сума.
4. **Шапка:** `N agents · parallel fan-out · Xs total · $Y`; у кожній колонці — `Xs · $Y`, score і міні-картки знахідок
   (`file:line`).
5. **View trace** у колонці → відкривається той самий drawer, що на сторінці PR:
   - configuration;
   - stats (токени, вартість);
   - prompt assembly;
   - copy raw output;
   - live log.

   Закрити.
6. **Групи збігів.**
   - Показати групу, де 2+ агенти позначили одне місце: той самий файл, рядки перетинаються, заголовки схожі.
   - Сказати, що оригінальні знахідки й атрибуція агенту збереглися.
   - Правило: збіг файлу, перетин рядків і ≥2 спільні слова в заголовку, або ≥1 слово при перетині ≥0.5.
     Поріг підняли з 1 до 2 слів після першого демо.
7. **Where agents disagree** → увімкнути **Show only conflicts**.
   - Видно, хто що позначив з якою severity, а хто «did not flag».
   - Вимкнути.
8. **Перемикач Tabs.**
   - Вкладка агента: summary-картка (score, summary, View trace, `s · $`).
   - Список FindingCard: confidence, suggested fix, кнопки Accept / Dismiss / Learn / Turn into eval case.
   - Натиснути **Accept** на одній знахідці.
9. **Сторінка Multi-Agent Review** в навігації.
   - Відкривається останній мультипрогін.
   - Кнопка **Start new review** веде на Configure run (вибір PR, ті самі галочки й оцінки). Показати й не
     запускати.
10. **(Опційно) «1 vs 3 агенти».** Одним реченням із ретро, на тому самому PR #12 і тій самій моделі:
    - 3 агенти коштують ≈ 4.4× від одного агента і займають ≈ 1.6× його часу (паралельно, а не 3×);
    - вони знайшли 3× більше різних проблем, зокрема CRITICAL, яку Security-агент сам не бачив.

## Частина 2 — Export to CI (домашка, PDF стор. 29–32)

1. **Агент Security Reviewer → вкладка CI.**
   - Інсталяція в `123QWQ123/devdigest-ci-demo`, версія workflow, історія ранів, селектор **Fail CI on**.
2. **Add to CI** → майстер, крок **Target**.
   - GitHub Actions позначений як рекомендований.
   - CircleCI, Jenkins і Generic CLI показані вимкненими з позначкою «soon».
3. **Крок Preview.** Пройтися файлами:
   - `.devdigest/agents/security-reviewer.yaml` — manifest. Схема `AgentManifest` та сама, що в runner.
   - `.devdigest/skills/*.md`.
   - `.devdigest/memory.jsonl` — порожній; пам'ять з'явиться пізніше.
   - `.github/workflows/devdigest-review.yml` — редагований. Наголосити на чотирьох речах:
     - тригер `pull_request` (opened, synchronize), без `pull_request_target`;
     - `permissions: contents: read, pull-requests: write`;
     - `OPENROUTER_API_KEY` береться із Secrets, значення ключа студія не бачить;
     - сторонні actions закріплені по SHA, runner запускається як `node .devdigest/runner/index.js`.
4. **Крок Configure.** Вибрати спосіб публікації і **Fail CI on → critical**. Сказати, що це значення потрапить у
   manifest.
5. **Крок Install** → **Create PR**.
   - Атомарний коміт у гілку `devdigest/ci` і PR, не в `main`.
   - Згадати, що є альтернатива — завантажити zip.
   - Відкрити посилання на PR.
6. **GitHub, install-PR.**
   - Коротко переглянути diff: permissions, тригери, секрет.
   - Settings → Secrets → видно лише **ім'я** `OPENROUTER_API_KEY`.
   - Settings → Rules → ruleset із required check «DevDigest Review».
   - Дочекатися зеленого check і змерджити install-PR.
7. **Тестовий PR.** Відкрити PR з гілки `feat/diagnostics` (не з fork) → вкладка Actions → workflow запустився
   автоматично.
   - Показати лог кроку runner. Вирізати очікування.
8. **Результат на PR.**
   - Коментар або рев'ю з CRITICAL на рядку з `exec(...)`.
   - Check **DevDigest Review — червоний**; кнопка мержу заблокована ruleset (`BLOCKED`).
9. **(Якщо потрібна назва PR у CI Runs)** імпортувати цей PR у студію.
10. **Студія → CI Runs → Refresh.**
    - Новий рядок: repo, PR, агент, статус **blocked**, знахідки (1+ critical), $, тривалість, посилання на job.
    - Сказати: ingest працює pull-based, тобто студія сама тягне артефакт `devdigest-result.json` з GitHub API.
      API студії лишається на 127.0.0.1, вебхука немає.
      Перевіряються схема, SHA і repo; результат записується в `agent_runs` з `source='ci'`.
11. **Клік по посиланню на job** → відкривається той самий run у GitHub Actions.
    - Повернутися на вкладку CI агента: у історії з'явився новий ран.

## Фінал (30 с)

- Обидві фічі працюють разом після спільного мержу, це стенд після обох PR.
- Два PR у fork: #26 (Multi-Agent Review) і #27 (Export to CI). Перед кожним PR пройшли `/pr-self-review` з PASS і
  CI з 6/6 зелених перевірок.
- Підсумок і цифри — у ретро: `docs/retros/2026-12-16-l07-multi-agent-review-and-export-to-ci.md`.

## Чого не показуємо (і чому)

- **CircleCI / Jenkins / CLI.** Генераторів для них немає, тому в майстрі вони вимкнені за рішенням спеки.
- **Compose Review drawer.** Поза скоупом A.
- **Збій одного агента, що не скасовує інших (AC-11).** Це перевірено на демо фічі A, у відео необов'язково.
  Якщо показувати: тимчасово поставити одному агенту неіснуючу модель → у його колонці «run failed», дві інші
  колонки завершуються нормально. Після цього повернути модель.
