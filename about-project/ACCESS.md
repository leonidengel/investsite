# 🔐 ACCESS — доступы к проекту

Где какие доступы лежат и какие нужны. **Этот файл не содержит значений секретов** —
репозиторий публичный, а креды дают полный доступ к Cloudflare/Zerion.
Сводка **со значениями** — в `../HANDOFF.md` (в `.gitignore`, НЕ коммитить).

> ⚠️ **Никогда не коммить значения ключей в репозиторий.** Папка `credentials/`
> и файл `HANDOFF.md` уже в `.gitignore` — там они и должны оставаться.
> Перед push проверяй `git status`.

---

## Где лежат секреты (на этом Mac)

Папка **`credentials/`** в корне проекта (в `.gitignore`):

```
credentials/
├── README.md                    ← индекс доступов (локальный)
├── zerion-key.txt               ← API-ключ Zerion  ⚠️ секрет
├── cloudflare-token.txt         ← API-токен Cloudflare (cfat_...)  ⚠️ секрет (РАБОЧИЙ)
└── wrangler/config/default.toml ← OAuth-креды wrangler  ⚠️ секрет (ПРОТУХЛИ)
```

Плюс **`HANDOFF.md`** в корне — полная сводка (описание + все ключи + нюансы + планы),
тоже в `.gitignore`.

Читай значения **только** из локальных файлов. Не копируй их в доки, код, коммиты,
чаты. Если нужно передать другому ИИ — укажи путь к файлу, пусть читает сам.

---

## 1. Cloudflare (хостинг + KV)

- **Аккаунт:** leonidengel1@gmail.com
- **Account ID:** `7beedd406ca090ad9f054c96b6ac468b`
- **Дашборд:** https://dash.cloudflare.com
- **Worker'ы:** `portfolio` (дашборд+пулы), `lp` (лендинг)
- **KV namespace:** binding `DATA`, id `4456a772c48d459c8470e322052c0c4c`
- **Домен деплоя:** `https://portfolio.leonidengel.workers.dev`
- **Лендинг:** `https://lp.leonidengel.workers.dev`

### Авторизация wrangler

**Способ 1 (рабочий) — API-токен через env:**
- Файл: `credentials/cloudflare-token.txt` (формат `cfat_...`)
- Токен имеет права на Workers Scripts + KV Storage (проверено 2026-12-19: работает
  `wrangler deploy`, KV REST API, GH Actions).
- `wrangler whoami` / `verify` может выдавать «Invalid API Token» — **известная
  особенность** cfat-токенов, на реальных вызовах всё работает.
- Деплой:
  ```bash
  CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
  CLOUDFLARE_ACCOUNT_ID="7beedd406ca090ad9f054c96b6ac468b" \
  npx wrangler deploy
  ```
- Если токен протух/отозван: дашборд Cloudflare → My Profile → API Tokens →
  создать новый с шаблоном «Edit Cloudflare Workers» (+ KV Storage), обновить
  `credentials/cloudflare-token.txt` и GitHub-секрет `CLOUDFLARE_API_TOKEN`.

**Способ 2 — OAuth wrangler (⚠️ ПРОТУХ):**
- `credentials/wrangler/config/default.toml` — токен истёк 2026-08-01, refresh не сработал.
- `npx wrangler whoami` → «Not logged in. Your auth token has expired…».
- При необходимости: `npx wrangler login` (интерактивно, браузер), затем
  `cp ~/.wrangler/config/default.toml credentials/wrangler/config/default.toml`.

### Секреты Worker'а (Cloudflare secrets)

| Secret | Статус | Значение / как задать |
|---|---|---|
| `ZERION_API_KEY` | ✅ задан | содержимое `credentials/zerion-key.txt`; обновить: `npx wrangler secret put ZERION_API_KEY` (с env токеном) |
| `GITHUB_DISPATCH_TOKEN` | ✅ задан (2026-12-19) | временно — OAuth-токен `gh` (`gh auth token`, scopes repo/workflow); лучше заменить на fine-grained PAT (Actions: write на `leonidengel/investsite`). Нужен для `workflow_dispatch` из крона воркера и `/api/refresh` |

Посмотреть список: `npx wrangler secret list` (значения не показываются — это нормально).

---

## 2. Zerion (данные портфелей)

- **Файл ключа:** `credentials/zerion-key.txt`
- **Тариф:** Developer (free)
- **Secret Cloudflare:** `ZERION_API_KEY`; **Secret GitHub:** `ZERION_API_KEY`
- **Документация:** https://developers.zerion.io/reference/getwalletportfolio
- Авторизация: `Authorization: Basic base64(ключ + ":")` в заголовке.
- **Лимиты (2026):**
  - `ratelimit-org-day-limit: 2000` запросов/сутки на организацию;
  - `ratelimit-org-second-limit: 3` запроса/сек;
  - `ratelimit-freeorgip-limit: 3` — «Too many free organizations»: с общих IP
    (включая **все egress-IP Cloudflare Workers**) бесплатные организации получают
    **429 навсегда**. Поэтому запросы к Zerion делает **не воркер**, а GitHub Actions
    (`scripts/sync-portfolio.mjs`) / Mac.

---

## 3. GitHub (репозиторий + CI)

- **Репозиторий:** https://github.com/leonidengel/investsite (публичный)
- **Владелец:** leonidengel
- **CLI:** `gh` (бинарник `~/.local/bin/gh`, уже залогинен в keyring).
  Если нет в PATH:
  ```bash
  export PATH="$HOME/.local/bin:$PATH"
  gh auth status
  ```
  `gh auth status` → logged in as leonidengel, scopes: gist, read:org, repo, workflow.
  Получить токен при необходимости: `gh auth token`.

### Секреты GitHub Actions (Settings → Secrets and variables → Actions)

| Секрет | Где используется | Значение = |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | deploy-worker.yml, sync-pools.yml, sync-portfolio.yml | `credentials/cloudflare-token.txt` |
| `CLOUDFLARE_ACCOUNT_ID` | deploy-worker.yml, sync-pools.yml, sync-portfolio.yml | `7beedd406ca090ad9f054c96b6ac468b` |
| `ZERION_API_KEY` | sync-portfolio.yml | `credentials/zerion-key.txt` (добавлен 2026-12-19) |

Обновить секрет: `gh secret set CLOUDFLARE_API_TOKEN` (вставить значение).
Посмотреть список: `gh secret list` (значения GitHub не отдаёт — это нормально).

### Workflows

| Файл | Триггер | Что делает |
|---|---|---|
| `deploy-worker.yml` | push в main, workflow_dispatch | `npx wrangler deploy` |
| `sync-portfolio.yml` | workflow_dispatch (крон воркера/кнопка Refresh), cron `*/15 * * * *` | `node scripts/sync-portfolio.mjs` |
| `sync-pools.yml` | workflow_dispatch (крон воркера), push, cron `17 * * * *` | `node scripts/sync-pools.mjs` |

> GitHub `schedule` сильно задерживается, а после 60 дней без коммитов workflow
> выключается (`disabled_inactivity`) — включить обратно: `gh workflow enable <file>`.

---

## 4. Внешние API (ключи НЕ нужны)

| Источник | Endpoint | Зачем | Статус с IP Cloudflare |
|---|---|---|---|
| cbr-xml-daily.ru | `www.cbr-xml-daily.ru/daily_json.js` + `/archive/YYYY/MM/DD/` | курс USD ЦБ РФ (+ архив за 7 дней для графика) | ✅ 200 |
| CoinGecko | `api.coingecko.com/api/v3/...` | BTC/ETH/USDT (фолбэк), total mcap, недельные графики | ❌ 429 (используется из GH Actions) |
| BestChange | `www.bestchange.ru/tether-bep20-to-sberbank.html` | USDT→₽ (лучший курс из таблицы, HTML windows-1251 ~690KB) | только GH Actions ✅ 200 (воркер не парсит) |
| Coinpaprika | `api.coinpaprika.com/v1/global` | fallback total mcap | ❌ 402 payment_required |
| CoinLore | `api.coinlore.net/api/global/` | fallback total mcap | ✅ 200 |
| Coinbase | `api.coinbase.com/v2/prices/...` | fallback BTC/ETH | ✅ 200 |
| alternative.me | `api.alternative.me/fng/` | Fear & Greed | ✅ 200 |
| DefiLlama | `yields.llama.fi/...` | пулы + chart APY | только GH Actions |
| Aave V3 RPC | per-chain endpoints | Health Factor | GH Actions |

> BestChange API платный/недоступен, но HTML-страница направления отдаётся из GH Actions: парсим
> лучший (максимальный) курс из таблицы (USDT BEP20 → Сбербанк RUB), фолбэк — средневзвешенный.
> Fallback USDT→₽ — CoinGecko tether/rub.
> MOEX в проекте не используется
> (AKMMA и MOEX-курсы удалены 2026-12-25).

---

## 5. Безопасность

Эти креды дают **полный доступ** к аккаунту Cloudflare и данным Zerion.

- ❌ Не публикуй папку `credentials/` и `HANDOFF.md`, не коммить их.
- ❌ Не вставляй значения ключей в код, доки, коммиты, чаты, issue.
- ❌ Не клади `credentials/wrangler/config/default.toml` в репо (там OAuth-токен).
- ✅ Перед `git add` проверяй `git status` — `credentials/` и `HANDOFF.md` не должны светиться.
- ✅ Проверка: `git check-ignore -v credentials/ HANDOFF.md` → должны быть в `.gitignore`.
- ✅ Передача другому ИИ: укажи **путь** к файлу с секретом (или к `HANDOFF.md`), пусть читает сам.

### Отозвать доступы (если скомпрометированы)

- **Cloudflare токен:** дашборд → My Profile → API Tokens → Roll/Delete.
- **wrangler OAuth:** дашборд → My Profile → API Tokens → OAuth apps → Revoke.
- **Zerion ключ:** https://developers.zerion.io → настройки → regenerate API key,
  затем `npx wrangler secret put ZERION_API_KEY` + `gh secret set ZERION_API_KEY`.
- **GitHub секреты:** Settings → Secrets → обновить (старое значение перестанет работать в CI).
- **gh CLI:** `gh auth logout` / реинициализация.
