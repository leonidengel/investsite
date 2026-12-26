# 📐 ARCHITECTURE — устройство Investsite

Подробное описание архитектуры проекта «Investsite» (дашборд инвест-портфеля).
Этот файл — **главная справка для разработчика/ИИ**: как всё устроено и почему так.

> Краткий обзор и быстрый старт — см. `HANDBOOK.md`.
> Доступы и ключи — см. `ACCESS.md` (сводка в `../HANDOFF.md`).

---

## 1. Что это

Веб-дашборд инвест-портфеля на **Cloudflare Workers (бесплатный тариф)**. Показывает:

- **Дашборд** (`/`): состав портфеля по 3 кошелькам (Rabby, Tangem + Other assets) — высокая сегментированная полоса,
  курсы валют/индекс страха и жадности, карточки позиций с APR/Health Factor.
  Верхний ряд — 2 отдельных кубика (`.top-row > .card.top-card`) одинаковой ширины: слева **Full Portfolio**
  (стоимость и изменение за период, без графика → `/dash3.js` → `fpHtml()`; ниже — высокая полоса
  состава портфеля `portfolioBarHtml`: Own (#2563eb) → Own in DeFi (#60a5fa) → Borrowed (#bfdbfe); подписи и суммы — внутри сегментов полосы, над ней — Total own funds / Borrowed) | справа Markets.
  Блок Russian Instruments удалён (2026-12-25).
- **Горячие пулы** (`/pools`): топ-50 пулов в 3 категориях (Blue-chip / Stable / Fix),
  APY за окна 24ч/7–180 дней, детали пула по клику (график APY).

Деплой: **https://portfolio.leonidengel.workers.dev** (Worker `portfolio`) +
лендинг-заглушка на отдельном Worker `lp` (https://lp.leonidengel.workers.dev).

---

## 2. Стек

| Слой | Технология |
|---|---|
| Хостинг + вычисления | Cloudflare Workers (бесплатный тариф, 100к запросов/сутки) |
| Хранилище | Cloudflare KV (binding `DATA`), бесплатный лимит |
| Код | Vanilla JS (ES modules), без бандлера/фреймворка |
| Фронтенд | Статичный HTML + клиентский JS (без React/Vue) |
| Внешние синки | GitHub Actions + Node-скрипты (`scripts/*.mjs`) |
| Репозиторий | https://github.com/leonidengel/investsite (публичный) |

Внешних npm-зависимостей **нет** (только `wrangler` через npx). Deps в package.json
не нужны — это чистый Cloudflare Worker + Node-скрипты на встроенных API.

---

## 3. Структура файлов

```
portfolio/
├── wrangler.toml                ← Worker «portfolio»: main=src/index.js, cron */15, KV DATA
├── src/
  │   ├── index.js                 ← точка входа Worker'а: роуты, refreshAll, dispatchWorkflow, getSnapshot
│   ├── dashboard.js             ← DASHBOARD_HTML + DASHBOARD_JS + DASHBOARD_JS2 + DASHBOARD_JS3
│   │                              (оболочка дашборда + клиентский JS в 3 файлах)
│   ├── config.js                ← Кошельки, токены пулов, палитра
│   ├── rates.js                 ← Курсы валют (CoinGecko/Coinbase/ЦБ) + F&G + mcap
│   ├── rf.js                    ← кошелёк Other assets: ручные активы (KV manual)
│   └── pools.js                 ← Логика пулов: классификация, средние APY, рендер
├── scripts/
│   ├── sync-portfolio.mjs       ← ВНЕШНИЙ синк: Zerion + РФ + ручные + история + курсы → KV
│   └── sync-pools.mjs           ← ВНЕШНИЙ синк пулов (DefiLlama → KV)
├── .github/workflows/
│   ├── deploy-worker.yml        ← авто-деплой Worker'а при пуше в main
│   ├── sync-portfolio.yml       ← cron */15 + dispatch → sync-portfolio.mjs
│   └── sync-pools.yml           ← cron 17 * * * * + push + dispatch → sync-pools.mjs
├── lp/                          ← Отдельный Worker «lp» (лендинг-заглушка)
│   ├── wrangler.toml
│   └── src/index.js
├── credentials/                 ← ⚠️ СЕКРЕТЫ (в .gitignore, НЕ в репо!) → ACCESS.md
├── about-project/               ← ЭТА папка (развёрнутая документация)
├── HANDOFF.md                   ← ⚠️ секретный конспект (в .gitignore)
├── README.md, STRUCTURE.md, PLANS.md   ← актуальные краткие доки в корне
└── .sync-out/, .wrangler/       ← локальные кэши (в .gitignore, удаляются без последствий)
```

### Роли модулей (что где менять)

| Хочешь изменить | Файл |
|---|---|
| Добавить/удалить кошелёк | `src/config.js` → `WALLETS` |
| Изменить кошелёк Other assets | `src/config.js` → `RF_WALLET` (id/name), ручные активы — KV `manual` |
| Список токенов для пулов | `src/config.js` → `POOL_BLUE_TOKENS` / `POOL_STABLE_TOKENS` |
| Новый API-endpoint / роут | `src/index.js` → `fetch()` (секция маршрутов) |
| Логику расчёта курсов | `src/rates.js` |
| Логику кошелька Other assets | `src/rf.js` → `rfWalletSnapshot()` |
| Внешний вид дашборда | `src/dashboard.js` (HTML/CSS + DASHBOARD_JS / DASHBOARD_JS2) |
| Внешний вид пулов | `src/pools.js` → `renderPoolsPage()` |
| Порог TVL пулов | `src/pools.js` → `MIN_TVL` |
| Синк портфеля (Zerion/история/курсы) | `scripts/sync-portfolio.mjs` |
| Расписание крона Worker'а | `wrangler.toml` → `[triggers] crons` |
| Расписание CI | `.github/workflows/*.yml` |

---

## 4. Критичное ограничение: бесплатный тариф Workers

Это **главное**, что диктует всю архитектуру. Два жёстких лимита:

### 4.1. CPU: 10 мс на запрос

Fresh isolate на каждый запрос, без JIT-разогрева. Парсинг тяжёлых JSON
(например, дамп DefiLlama 10.9 MB ≈ 40 мс CPU) **не помещается**. Поэтому:

- **Тяжёлую работу делает внешний скрипт** `scripts/sync-pools.mjs` (запускается
  в GitHub Actions). Он пишет готовые строки в KV, Worker только отдаёт их (≈0 CPU).
- **Сборку портфеля тоже делает внешний скрипт** `scripts/sync-portfolio.mjs`
  (Zerion + ручные активы + курсы + история) — не только из-за CPU, но и потому что
  **с egress-IP Cloudflare Zerion отдаёт 429** (см. §10). Скрипт пишет готовый
  `snapshot` в KV, Worker его только читает.

### 4.2. Размер ответа: ~18.9 KB

Эмпирически (проверено): тело ответа обрезается где-то между **18 880 и 19 139 байт**.
20000 → 19139 обрезанный. **Считать надо в байтах (UTF-8), а не символах** —
значки ₿/₽/→/Ξ весят 2–3 байта, и строка в 19000 символов может оказаться 19400 байт.

Поэтому клиентский код дашборда разбит на **три файла**:

| Файл | Размер (на 2026-12-19) | Содержимое |
|---|---|---|
| HTML-оболочка (`/`) | ~11.6 KB | разметка + CSS |
| `/dash.js` | ~17.7 KB | основная логика рендера |
| `/dash2.js` | ~10.0 KB | курсы, виджеты Total M.Cap/Fear Index/Bitcoin/Ethereum/USD ЦБ/USDT, полоса состава портфеля, ручные активы |
| `/dash3.js` | ~7.8 KB | графики BTC/ETH/USDT/Total M.Cap + Full Portfolio (цифры без графика), старт поллинга |

И пулы по той же причине: страница `/pools` — лёгкая оболочка (~8–14 KB),
данные браузер тянет из `/api/pools?cat=blueChip|stableCoin|fix` **по одной
категории** (все 150 пулов одним JSON ≈ 29 KB — не проходят).

> ⚠️ **Правило: при любом изменении клиентского JS проверяй байт-размер через
> `Buffer.byteLength(code, 'utf8')` и держи запас от 18 880.** См. HANDBOOK.md §3.1.

---

## 5. Потоки данных

### 5.1. Дашборд (runtime, по запросу браузера)

```
Браузер → GET /                → HTML-оболочка (статика из dashboard.js)
Браузер → GET /dash.js         → DASHBOARD_JS (статика)
Браузер → GET /dash2.js        → DASHBOARD_JS2 (статика)
Браузер → GET /dash3.js        → DASHBOARD_JS3 (Full Portfolio)
Браузер → GET /api/data        → snapshot из KV (портфели)
Браузер → GET /api/rates       → курсы из KV
Браузер → GET /api/history     → история стоимости из KV
Браузер → GET /api/defirates   → APR/TVL позиций (regex-извлечение из KV-чанков)
```

Всё рендерится **в браузере**. Worker на этих запросах делает почти ноль работы
(только чтение KV + отдача строки).

### 5.2. Внешний синк портфеля (GitHub Actions, каждые 15 мин)

`.github/workflows/sync-portfolio.yml` → `scripts/sync-portfolio.mjs`:

```
refreshRates(env)          → CoinGecko/Coinbase/F&G + BestChange (USDT→₽) + CBR USD → KV rates
refreshAll(env)            → Zerion portfolio+positions (2 кошелька, + Aave Health Factor)
                           → rfWalletSnapshot(env): ручные активы (KV manual, ₽)
                           → KV snapshot + точка истории {t,total,mcap} → KV history
```

- Запускается с IP GitHub Actions (Azure) — там Zerion и CoinGecko доступны (200).
- Пишет KV через **Cloudflare REST API** (`/accounts/{acc}/storage/kv/namespaces/{ns}/values/{key}`),
  адаптер `env.DATA.get/put` собирается в скрипте.
- Локальный запуск — см. HANDBOOK.md §1.
- **Почему не в Worker'е:** см. §10 (Zerion 429 `freeorgip` с общих egress-IP Cloudflare).

### 5.3. Внешний синк пулов (GitHub Actions, раз в час)

`.github/workflows/sync-pools.yml` → `scripts/sync-pools.mjs`:

```
fetch yields.llama.fi/pools (10.9 MB)
  → classifyPools (blue-chip / stable / fix по watchlist)
  → fetchChartMeans (средние APY 7/30/60/90/120/180d, с ретраями на 429)
  → renderPoolsPage (HTML-оболочка)
  → renderApiJsonCategory (JSON на категорию)
  → buildRates (APR/TVL по протоколам, по сетям)
  → npx wrangler kv key put --binding DATA ... --remote (всё в KV)
```

### 5.4. Крон Worker'а (каждые 15 мин)

`wrangler.toml` → `scheduled()` в `src/index.js`:

```
dispatchWorkflow("sync-portfolio.yml") → workflow_dispatch GH-синка (секрет GITHUB_DISPATCH_TOKEN)
ensurePools(env)   → если poolsIndex старше ~55 мин → dispatch sync-pools.yml
```

Портфель и курсы воркер **не** обновляет — это делает `sync-portfolio.mjs` в CI.
Причина: с IP Cloudflare Zerion отвечает 429, а CoinGecko — 429 Rate Limit.
GitHub `schedule` на этом репо сильно задерживается (и выключается после 60 дней
без коммитов — `disabled_inactivity`), поэтому синк триггерим из крона воркера
через `workflow_dispatch`.

### 5.5. `/api/refresh` (кнопка Refresh на дашборде)

```
GET /api/refresh:
  - возвращает текущий snapshot из KV (свежесть — до 15 мин, её обеспечивает GH-синк)
  - в waitUntil: dispatchWorkflow("sync-portfolio.yml")
  - секрет Worker'а GITHUB_DISPATCH_TOKEN задан → шлёт
    POST /repos/leonidengel/investsite/actions/workflows/sync-portfolio.yml/dispatches
    (мгновенный запуск CI-синка). Без токена — просто отдаёт snapshot.
```

`refreshAll` из воркера **не вызывается** (иначе 429 от Zerion затёрли бы хороший
снапшот ошибками). `getSnapshot` при пустом KV возвращает
`{updatedAt, wallets: [], error: "snapshot not synced yet"}` — тоже без вызова Zerion.

---

## 6. Кошельки и активы

В `src/config.js`:

| Кошелёк | Адрес / источник | Валюта карточки |
|---|---|---|
| **Rabby wallet** | `0x8d957ca626df9280dc0662f39fc76d4f250ae2f1` (Zerion) | USD |
| **Tangem wallet** | `0x074AEB6A74Ba6623966a095F7349E187Ebb4AbEb` (Zerion; изменён 2026-11-04, старый `0x374d…577b` не используется) | USD |
| **Other assets** (бывший Russian Stocks) | синтетический, только ручные активы | **RUB** |

Other assets — **не блокчейн**, считается в `rfWalletSnapshot()` (AKMMA и MOEX удалены 2026-12-25):
- Ручные активы (золото/наличные/вклады; ➕ Add asset — название + стоимость ₽, удаление ✕):
  хранятся в KV `manual` как `[{id, name, value}]`; старый формат `{units, priceRub}` поддерживается.
- После POST/DELETE `/api/manual` функция `updateSnapshotRF()` сразу пересобирает wallet-c
  в `snapshot` (не дожидаясь GH-синка).
- Для общей полосы состава (в USD) конвертируется через курс USDT→₽ (`valueUsd`, `categoriesUsd`).

### Нетто-состав (важная логика!)

Полоса показывает **DeFi за вычетом долга**, чтобы сумма «All wallets» **всегда**
совпадала с суммой сегментов полосы. Долг — отдельным сегментом Borrowed (и строкой «💳 Debt»).

Реализация в `combined()` (dashboard.js):
```js
const defiNet = Math.max(cats.defi - cats.borrowed, 0);
// верхняя сумма = stable + crypto + defiNet (= сумма сегментов)
```

---

## 7. Категории пулов

В `classifyPools()` (`src/pools.js`), фильтр: `tvlUsd ≥ MIN_TVL ($40K)`, не outlier, apy > 0:

| Категория | Условие |
|---|---|
| **blueChip** | LP-пара из 2 токенов watchlist, есть ≥1 blue-chip, не чисто стейбл |
| **stableCoin** | LP-пара из 2 стейблкоинов watchlist |
| **fix** | одиночная монета watchlist (лендинг/стейкинг) |

Топ-50 по APY в каждой. Нормализация символов: `USDC.E → USDC`, `USD₮0/USDT0 → USDT`.

---

## 8. KV-ключи (binding `DATA`)

| Ключ | Кто пишет | Что хранит |
|---|---|---|
| `snapshot` | sync-portfolio.mjs (GH Actions) | портфели кошельков (для `/api/data`) |
| `rates` | sync-portfolio.mjs (fallback — воркер при TTL>20м) | курсы + F&G + mcap (TTL 20 мин) |
| `history` | sync-portfolio.mjs (saveHistoryPoint) | сырой ряд `{t,total,mcap}[]`, 15 мин, cap 4000 (~41 день) |
| `historyDaily` | sync-portfolio.mjs (saveHistoryPoint) | дневной ряд (1 точка/UTC-день), cap 400 — для годового графика (`/api/history?days=365`) |
| `coinCharts` | sync-portfolio.mjs (refreshCoinCharts, кэш 55 мин) | недельные ряды BTC/ETH (USD), USDT→₽ и USD ЦБ РФ `{updatedAt, btc, eth, usdt, usdtScale, usdCbr}` |
| `manual` | `/api/manual` POST/PATCH/DELETE | ручные активы Other assets: `[{id, name, value, enabled}]` |
| `poolsHtml` | sync-pools.mjs | HTML-оболочка `/pools` |
| `poolsIndex` | sync-pools.mjs | `{updatedAt, cats:[...]}` для `/api/pools` |
| `poolsJson:blueChip` | sync-pools.mjs | JSON категории для `/api/pools?cat=` |
| `poolsJson:stableCoin` | sync-pools.mjs | — // — |
| `poolsJson:fix` | sync-pools.mjs | — // — |
| `defiRates` | sync-pools.mjs | индекс сетей ставок |
| `defiRates:{chain}` | sync-pools.mjs | APR/TVL по протоколам, на сеть |

> KV имеет **eventual consistency** (~до 60 сек). После `kv key put`/REST-записи
> старое значение может отдаваться ещё около минуты. Это норма, не баг.
> Особенно актуально после записи из синк-скриптов.

---

## 9. API-endpoints (`src/index.js`)

| Метод + путь | Что делает |
|---|---|
| `GET /` | HTML-оболочка дашборда |
| `GET /dash.js`, `/dash2.js`, `/dash3.js` | клиентский JS (основной / курсы+F&G+ручные / Full Portfolio + графики Markets) |
| `GET /pools` | HTML-оболочка пулов (из KV `poolsHtml`) |
| `GET /api/data` | snapshot портфелей |
| `GET /api/rates` | курсы + F&G + mcap (`mcapSource`) |
| `GET /api/charts` | недельные графики BTC/ETH (USD), USDT→₽ и USD ЦБ РФ из KV `coinCharts` |
| `GET /api/history?days=7` | история стоимости: `days≤45` — сырой `history`, `days>45` — дневной `historyDaily`; окна прореживаются до ≤200 точек |
| `GET /api/pools` | индекс категорий `{updatedAt, cats}` |
| `GET /api/pools?cat=blueChip` | пулы одной категории |
| `GET /api/defirates?q=Сеть~проект~символ,...` | APR/TVL позиций |
| `GET /api/manual` | список ручных активов |
| `POST /api/manual` | добавить `{name, value}` (₽; старый `{symbol,name,units,priceRub}` тоже принимается) |
| `PATCH /api/manual` | переключить галочку `{id, enabled}` (учитывать в итоге) |
| `DELETE /api/manual?id=` | удалить ручной актив |
| `GET /api/refresh` | вернуть текущий snapshot из KV (+ dispatch GH-синка в фоне) |

---

## 10. Внешние API и их состояние (проверено 2026-12-19)

| Источник | Что берём | Статус с IP Cloudflare Worker'а | Статус с Mac / GH Actions | Нюанс |
|---|---|---|---|---|
| **Zerion** (ключ) | портфели кошельков | ❌ **429** `Too many free organizations` (лимит `freeorgip`) | ✅ 200 | поэтому синк в GH Actions; воркер к Zerion не ходит |
| **CoinGecko** | BTC/ETH/USDT (фолбэк), total mcap, недельные графики | ❌ 429 Rate Limit (без UA — 403) | ✅ 200 (с внятным UA) | курсы обновляет GH-синк; воркер — fallback |
| **BestChange** | USDT→₽ (лучший курс из таблицы USDT BEP20→Сбербанк, HTML windows-1251) | (не используется — 690KB) | ✅ 200 | только GH-синк (`fetchBestChangeUsdt`); фолбэк — средневзвешенный/CoinGecko |
| **Coinpaprika** | total mcap fallback | ❌ 402 payment_required | ✅ 200 | оставлен fallback после CoinGecko |
| **CoinLore** `api.coinlore.net/api/global/` | total mcap fallback | ✅ 200 | ✅ 200 | рабочий fallback для воркера |
| **Coinbase** | BTC/ETH spot | ✅ 200 | ✅ | fallback цен |
| **cbr-xml-daily.ru** | USD → ₽ (ЦБ РФ) + архив по дням | ✅ 200 | ✅ | зеркало ЦБ; график USD — 7 дней архива |
| **alternative.me** | Fear & Greed | ✅ 200 | ✅ | — |
| **DefiLlama yields** | дамп пулов + chart | (в воркере не используется) | ✅ | только sync-pools.mjs (10.9 MB) |
| **Aave V3 (RPC)** | Health Factor | — (делает GH-синк) | ✅ | on-chain `eth_call` |

> Zerion: тариф developer: 2000 запросов/сутки, 3/сек, плюс `freeorgip` — «слишком много
> бесплатных организаций с одного IP» (все egress-IP Cloudflare). BestChange API платный,
> но HTML страницы направления доступен из GH Actions → USDT→₽ с BestChange (фолбэк CoinGecko).
> MOEX в проекте не используется (AKMMA и MOEX-курсы удалены 2026-12-25).

---

## 11. CI/CD (GitHub Actions)

| Workflow | Триггер | Что делает |
|---|---|---|
| `deploy-worker.yml` | push в main / вручную | `npx wrangler deploy` (деплой Worker'а «portfolio») |
| `sync-portfolio.yml` | `workflow_dispatch` из крона воркера (и ручной) / cron `*/15` | `node scripts/sync-portfolio.mjs` (портфель+курсы+история+rf) |
| `sync-pools.yml` | `workflow_dispatch` из крона воркера / push / cron `17 * * * *` / вручную | `node scripts/sync-pools.mjs` (пулы) |

Секреты GitHub Actions (см. ACCESS.md):
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ZERION_API_KEY`.

> GitHub `schedule` на free-тарифе сильно задерживается (наблюдалось: часовой cron
> фактически раз в 4–7 часов), а после 60 дней без коммитов расписание выключается
> (`disabled_inactivity`). Поэтому основной триггер синков — крон воркера +
> `GITHUB_DISPATCH_TOKEN` (`workflow_dispatch`); `gh workflow enable <file>` включает
> выключенный workflow обратно.

> Worker `lp` деплоится **вручную** (`cd lp && npx wrangler deploy` с API-токеном в env).

---

## 12. Архитектурные принципы (почему так)

1. **Клиентский рендеринг.** Worker отдаёт статику, браузер сам тянет JSON и рисует.
   Так Worker не тратит CPU на сборку HTML и не упирается в лимит ответа.

2. **Чанкинг всего тяжёлого.** Данные разбиты на куски < 18.9 KB: курсы — отдельно,
   история — отдельно, пулы — по категориям, ставки — по сетям.

3. **Внешний синк для тяжёлой работы и для «залипающих» API.** Дамп DefiLlama
   парсится в CI; Zerion и CoinGecko опрашиваются из CI (Azure-IP), т.к. с egress-IP
   Cloudflare они отдают 429. Worker — тонкий отдающий слой (только KV).

4. **Нетто-состав.** Долг вычитается из DeFi, чтобы верхняя сумма = сумме сегментов полосы.
   Долг показывается отдельно, не «прячется».

5. **Мультивалютность.** Other assets в ₽, остальное в USD. Для полосы состава всё
   приводится к USD через единый курс USDT→₽ (один источник, чтобы не было расхождений).

6. **Деградация, не падение.** Все внешние вызовы — с ретраями и fallback-источниками.
   Лучше стейл-кэш, чем ошибка.

7. **Не портить снапшот.** Воркер никогда не вызывает Zerion (429) и не перезаписывает
   снапшот/курсы неполными данными; источники, доступные из воркера (Coinbase,
   CoinLore), работают как fallback.

---

## 13. Особенности окружения (Mac)

- **DNS-блок workers.dev:** с сети этого Mac `*.workers.dev` не резолвится обычным DNS
  (публичный DoH резолвит). Для проверок — `curl --resolve host:443:<IP из DoH>`.
  См. HANDBOOK.md §1.
- **wrangler OAuth протух** (2026-08-01). Деплой — через `CLOUDFLARE_API_TOKEN` в env.
- Секреты: `credentials/` и `HANDOFF.md` (в `.gitignore`).
