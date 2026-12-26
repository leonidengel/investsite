# 📖 HANDBOOK — инструкция для разработчика/ИИ

Практическое руководство: как работать с проектом, где что менять, какие ловушки.
Рассчитан на **нового ИИ или человека**, который продолжает проект.

> Архитектура и потоки данных — см. `ARCHITECTURE.md`.
> Доступы и ключи — см. `ACCESS.md` (полная сводка — в `../HANDOFF.md`).

---

## 1. TL;DR — как начать

```bash
cd /Users/leonidengel/Downloads/projects/portfolio

# 1. Проверка синтаксиса всех исходников
for f in src/*.js scripts/*.mjs; do node --check "$f" || echo "BROKEN: $f"; done

# 2. Деплой вручную (OAuth wrangler протух — используем API-токен из credentials/)
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID="7beedd406ca090ad9f054c96b6ac468b" \
npx wrangler deploy

# 3. Обновить портфель/курсы локально (с Mac Zerion и CoinGecko работают)
ZERION_API_KEY="$(cat credentials/zerion-key.txt)" \
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b \
node scripts/sync-portfolio.mjs

# 4. Обновить пулы (после изменения watchlist/кода пулов)
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b \
node scripts/sync-pools.mjs
```

Живой сайт: **https://portfolio.leonidengel.workers.dev**
Пулы: **https://portfolio.leonidengel.workers.dev/pools**

> ⚠️ **DNS-блок на этой сети Mac:** `*.workers.dev` не резолвится обычным DNS
> (публичный DoH — резолвит). Проверять сайт из терминала так:
> ```bash
> IP=$(curl -sS "https://dns.google/resolve?name=portfolio.leonidengel.workers.dev&type=A" \
>   | python3 -c "import sys,json;print(json.load(sys.stdin)['Answer'][0]['data'])")
> curl -sS --resolve "portfolio.leonidengel.workers.dev:443:$IP" "https://portfolio.leonidengel.workers.dev/api/data"
> ```
> В zsh не клади `--resolve ...` в обычную переменную (нет word-splitting) — только инлайном.

---

## 2. Что где менять (шпаргалка)

| Задача | Файл + где именно |
|---|---|
| Добавить крипто-кошелёк | `src/config.js` → `WALLETS` (добавить `{id, name, address, sources}`) |
| Full Portfolio (левый верхний кубик, сверху: обзор + годовой график) | `src/dashboard.js` → `DASHBOARD_JS3` → `fpHtml()` / `fpSpark()` (`/api/history?days=365`, `/api/data`) |
| Полоса состава портфеля + Own/Borrowed (под Full Portfolio в левом верхнем кубике) | `src/dashboard.js` → `DASHBOARD_JS2` → `portfolioBarHtml()` |
| Ручные активы Other assets | `src/dashboard.js` → `DASHBOARD_JS2` → `manualHtml()` + `.man-chk` (PATCH); API `/api/manual`; `updateSnapshotRF()` в `src/index.js` |
| Добавить токен в пулы | `src/config.js` → `POOL_BLUE_TOKENS` / `POOL_STABLE_TOKENS` |
| Порог TVL пулов | `src/pools.js` → `const MIN_TVL` (сейчас 40 000) |
| Сколько пулов в категории | `src/pools.js` → `const TOP_N` (сейчас 50) |
| Окна APY (7/30/... дней) | `src/pools.js` → `POOL_PERIODS` |
| Частота крона воркера | `wrangler.toml` → `crons` (сейчас `*/15`: dispatchWorkflow + ensurePools) |
| Новый API-endpoint | `src/index.js` → блок `if (url.pathname === "/api/...")` |
| Внешний вид дашборда | `src/dashboard.js` (HTML/CSS в `DASHBOARD_HTML`, JS в `DASHBOARD_JS` / `DASHBOARD_JS2`) |
| Источники курсов | `src/rates.js` → `fetchPx()` / `fetchCbr()` / `fetchMcap()` |
| Логика кошелька Other assets | `src/rf.js` → `rfWalletSnapshot()` (ручные активы из KV `manual`) |
| Синк портфеля | `scripts/sync-portfolio.mjs` + `.github/workflows/sync-portfolio.yml` |
| Синк пулов | `scripts/sync-pools.mjs` + `.github/workflows/sync-pools.yml` |

---

## 3. ⚠️ ГЛАВНЫЕ ЛОВУШКИ (читай перед любым изменением)

### 3.1. Лимит ответа Worker'а ~18.9 KB (в БАЙТАХ, не символах)

**Самая частая причина сломанного деплоя.** Если клиентский JS (`/dash.js`,
`/dash2.js`) или HTML-страница превышает ~18 880 байт — Cloudflare **молча
обрежет** ответ, и в браузере будет `SyntaxError: Unexpected end of input`.

Проверять **всегда в байтах**:
```bash
node -e "import('./src/dashboard.js').then(m => {
  console.log('dash.js BYTES:', Buffer.byteLength(m.DASHBOARD_JS, 'utf8'));
  console.log('dash2.js BYTES:', Buffer.byteLength(m.DASHBOARD_JS2, 'utf8'));
  console.log('HTML BYTES:', Buffer.byteLength(m.DASHBOARD_HTML, 'utf8'));
})"
```
Держи запас от 18 880. Знаки ₿/₽/→/Ξ/€/£ весят 2–3 байта — строка в 19 000
символов может оказаться 19 500 байт.

Текущие (2026-12-25): HTML **11945**, dash.js **17721**, dash2.js **10213**, dash3.js **9596** — всё ок.

**Если превысил:** переноси код в следующий файл (`DASHBOARD_JS2` → `/dash2.js`,
`DASHBOARD_JS3` → `/dash3.js`) или сокращай. Сейчас: JS1 — основная логика рендера;
JS2 — курсы, виджеты Total M.Cap/Fear Index/Bitcoin/Ethereum/USD ЦБ/USDT, высокая полоса состава портфеля (`portfolioBarHtml`), ручные активы; JS3 — графики Bitcoin/Ethereum/USD ЦБ/USDT/Total M.Cap, Full Portfolio (правый верхний кубик) + старт поллинга `startDash2()`.

### 3.2. Шаблонные литералы: экранирование бэкслешей

Клиентский JS хранится **внутри** template-literal `` `...` `` в `dashboard.js`.
Поэтому:
- `\s` в regex клиента → пишешь `\\s` (иначе станет просто `s`)
- `\(` → `\\(`, `\d` → `\\d`
- `\"` → `"` или `'` (не экранируй кавычки обратным слешем внутри `` ` ``)
- `` ` `` (бэктик) внутри → экранируй `` \` ``
- `${` в клиентском коде (не для интерполяции) → `\${`

Если видишь в браузере странную ошибку парсинга regex или onerror-атрибута —
99% это потерянный бэкслеш. Проверка после правок: извлечь `DASHBOARD_JS` / `DASHBOARD_JS2`
в файл и прогнать `node --check`.

### 3.3. `onclick` с параметрами-строками

`JSON.stringify("WETH-USDC")` даёт `"WETH-USDC"` с двойными кавычками. Внутри
HTML-атрибута `onclick="openPool("WETH-USDC",...)"` это ломает парсинг.
Решение — экранировать кавычки в `&quot;`:
```js
var q = function (v) { return JSON.stringify(v).replace(/"/g, "&quot;"); };
```
Для кнопок с данными (например, удаление ручного актива `data-mid`) лучше вообще
не inline-onclick, а `data-*` + делегирование событий на `document` (см. `del-asset`
в `dashboard.js`).

### 3.4. KV eventual consistency (~до 60 сек)

После `wrangler kv key put` / `delete --remote` **или REST-записи из синка**
старое значение может отдаваться ещё около минуты. Если записал новый snapshot/rates,
а API всё равно отдаёт старый — **подожди 30–60 сек**, это не баг.
Не пытайся «исправить» кодом. Особенно заметно: записал `manual`/`snapshot`,
сразу вызвал `/api/refresh` — воркер мог прочитать старый KV.

### 3.5. Внешние API: что откуда доступно (проверено 2026-12-19)

| Источник | Из воркера (IP Cloudflare) | С Mac / GitHub Actions |
|---|---|---|
| Zerion | ❌ 429 `Too many free organizations` (лимит `freeorgip`) | ✅ 200 |
| CoinGecko | ❌ 429 Rate Limit (без UA — 403) | ✅ 200 |
| BestChange (HTML USDT→Сбербанк) | (не используется — 690KB) | ✅ 200 |
| Coinpaprika | ❌ 402 payment_required | ✅ 200 |
| CoinLore (mcap) | ✅ 200 | ✅ 200 |
| Coinbase, CBR (USD), alternative.me | ✅ | ✅ |

**Следствия:**
- Портфель/курсы/историю синкает **GitHub Actions** (`scripts/sync-portfolio.mjs`),
  запуск — `workflow_dispatch` из крона воркера (`GITHUB_DISPATCH_TOKEN`).
- Воркер к Zerion **не ходит** (и не должен — иначе 429 и испорченный снапшот).
- MOEX в проекте не используется (AKMMA и MOEX-курсы удалены 2026-12-25).
- Не убирай fallback'и: Coinbase (BTC/ETH), CoinLore (mcap), F&G, CoinGecko для USDT (если BestChange недоступен).

### 3.6. Не ретраить 4xx (кроме 429)

`fetchRetry` в `src/rates.js`: на 402/403/404 ретраев нет (постоянная ошибка), ждёт
на 429/5xx. Не возвращай старую логику с долгими ретраями — `/api/rates` раньше
отвечал 18 секунд. Сейчас ~0.4–2 сек.

### 3.7. `getRates` TTL = 20 минут

Курсы обновляет GH-синк (раз в 15 мин). TTL 20 мин нужен, чтобы воркер при запросе
`/api/rates` не перезаписывал свежие данные неполными fallback-значениями. Не уменьшай
TTL ниже ~16 мин без причины.

### 3.8. `dash.js` / `dash2.js` кэшируются CDN

После деплоя браузер может получать старый JS из CDN-кэша. Проверяй с
cache-buster: `curl "https://...workers.dev/dash.js?t=$(date +%s)"`.
В HTML уже стоит `cache-control: no-cache` на JS, но CDN иногда всё равно кэширует.

### 3.9. jsdom-тесты: подключай ОБА скрипта сразу

В реальном браузере `/dash.js` и `/dash2.js` грузятся в `<head>` синхронно до
любого fetch. В jsdom-тесте добавляй оба `<script>` **без await между ними** —
иначе `render()` из JS1 вызовется до загрузки JS2 и упадёт на `ratesHtml is not defined`.

### 3.10. wrangler OAuth протух → API-токен

`npx wrangler whoami` может писать `Not logged in / auth token has expired` — это
ожидаемо (OAuth от 2026-08-01 истёк). **Деплой делать так:**
```bash
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID="7beedd406ca090ad9f054c96b6ac468b" \
npx wrangler deploy
```
Токен `cfat_…` рабочий (проверено 2026-12-19), хотя `wrangler whoami` / `verify`
могут ругаться. На реальных вызовах (deploy, KV REST, GH Actions) всё работает.

### 3.11. `/api/refresh` не синкает портфель

Кнопка Refresh возвращает текущий snapshot из KV (свежесть — до 15 мин, её
даёт GH-синк) + делает `dispatchWorkflow("sync-portfolio.yml")` в фоне
(секрет Worker'а `GITHUB_DISPATCH_TOKEN` задан). **Не возвращай вызов `refreshAll`
в `/api/refresh`** — из воркера Zerion отдаст 429 и затрёт снапшот ошибками.

### 3.12. GitHub `schedule` ненадёжен

Cron GitHub Actions на этом репо сильно задерживается (наблюдалось: `17 * * * *`
фактически раз в 4–7 часов, `*/15` — один запуск за 4+ часа), а после 60 дней без
коммитов GitHub выключает расписание (`disabled_inactivity` — так было с
`Sync Pools`). Поэтому синки дёргает крон воркера (`*/15`) через `workflow_dispatch`
(`dispatchWorkflow` в `src/index.js`, секрет `GITHUB_DISPATCH_TOKEN`). Если workflow
всё же выключен — `gh workflow enable sync-portfolio.yml` (и `sync-pools.yml`).
Не полагайся на один `schedule`.

---

## 4. Проверка изменений: чеклист

После любого изменения клиентского кода:

1. **Синтаксис:** `node --check` на каждом изменённом файле (в т.ч. извлечённые
   `DASHBOARD_JS` / `DASHBOARD_JS2` в /tmp + `node --check`).
2. **Байт-размер:** см. §3.1 — все 3 файла под 18 880 байт.
3. **Локальный рендер (jsdom):** см. §5.
4. **Деплой + live-проверка** нужных endpoint'ов (с DoH+`--resolve`, см. §1).
5. **Коммит + push** (авто-деплой сработает сам — см. §6).

После изменения логики пулов (watchlist, MIN_TVL, классификация):
```bash
node scripts/sync-pools.mjs   # перегенерить данные в KV
```
После изменения логики портфеля/курсов:
```bash
node scripts/sync-portfolio.mjs   # локально (Mac IP) или gh workflow run sync-portfolio.yml
```

---

## 5. Локальные тесты через jsdom

jsdom **не входит** в проект (нет package.json/deps). Ставим во временную папку:

```bash
mkdir -p /tmp/jsdom-test && cd /tmp/jsdom-test && npm init -y && npm install jsdom
```

Тест дашборда (подключаем все три скрипта, стабаем fetch):
```js
const { JSDOM } = require("/tmp/jsdom-test/node_modules/jsdom");
const mod = await import("file:///.../src/dashboard.js?t=" + Date.now());
let html = mod.DASHBOARD_HTML
  .replace('<script src="/dash.js"></script>', "")
  .replace('<script src="/dash2.js"></script>', "")
  .replace('<script src="/dash3.js"></script>', "");
const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://x/" ,
  beforeParse(window) {
    window.__errs = []; window.onerror = (m) => window.__errs.push(String(m));
    window.fetch = async (u) => {
      const s = String(u);
      if (s.includes("/api/data"))   return { json: async () => SNAP };
      if (s.includes("/api/rates"))  return { json: async () => RATES };
      if (s.includes("/api/history"))return { json: async () => HIST };
      return { json: async () => ({}) };
    };
  }});
const w = dom.window, doc = w.document;
const s1 = doc.createElement("script"); s1.textContent = mod.DASHBOARD_JS; doc.head.appendChild(s1);
const s2 = doc.createElement("script"); s2.textContent = mod.DASHBOARD_JS2; doc.head.appendChild(s2);
await new Promise(r => setTimeout(r, 800));
console.log("ошибки:", w.__errs);
console.log("подблоков:", doc.querySelectorAll(".comb-col").length);
```

> `?t=Date.now()` в импорте — **обязателен**, иначе Node кэширует старый модуль
> после правок файла, и тест будет проверять неактуальный код.

Аналогично для пулов — после `node scripts/sync-pools.mjs` берём `.sync-out/pools.html`
+ стабаем `/api/pools?cat=`. (`.sync-out/` создаётся скриптом автоматически.)

---

## 6. Деплой

### Автоматически (основной способ)

Push в `main` → GitHub Actions `deploy-worker.yml` сам деплоит Worker.
Смотреть: `export PATH="$HOME/.local/bin:$PATH"; gh run list --workflow=deploy-worker.yml`.

### Вручную (если CI недоступен или быстро проверить)

```bash
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b npx wrangler deploy
# Worker «lp» (лендинг):
cd lp && CLOUDFLARE_API_TOKEN="$(cat ../credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b npx wrangler deploy
```

### Принудительное обновление данных

```bash
# портфель + курсы + история + rf (через CI)
export PATH="$HOME/.local/bin:$PATH"
gh workflow run sync-portfolio.yml
# или локально:
ZERION_API_KEY="$(cat credentials/zerion-key.txt)" \
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b node scripts/sync-portfolio.mjs

# пулы (через CI или локально)
gh workflow run sync-pools.yml
# или: node scripts/sync-pools.mjs (с env CLOUDFLARE_API_TOKEN/ACCOUNT_ID)
```

---

## 7. Частые задачи (рецепты)

### Добавить крипто-кошелёк
1. `src/config.js` → добавить в `WALLETS`: `{ id:"wallet-d", name:"...", address:"0x...", sources:[...] }`.
2. Push → авто-деплой. GH-синк (≤15 мин) подхватит, или `gh workflow run sync-portfolio.yml`.

### Добавить/удалить ручной актив (золото/вклад) в Other assets
- UI: карточка Other assets → ➕ Add asset → название актива + стоимость ₽.
- Удаление: кнопка **✕** в строке актива.
- API: `POST /api/manual` с `{name, value}` (₽; старый `{symbol,name,units,priceRub}` тоже принимается);
  `DELETE /api/manual?id=<id>`.
- Хранится в KV `manual` как `[{id, name, value, enabled}]`; учитывается в `rfWalletSnapshot()`.
- Галочка в строке актива (`enabled`): снятая — актив остаётся в списке (`excluded: true`), но не входит в итог/донат; `PATCH /api/manual` `{id, enabled}`.
- `updateSnapshotRF()` в `/api/manual` сразу пересобирает wallet-c в `snapshot` (не ждём GH-синк).

### Изменить список токенов для пулов
1. `src/config.js` → `POOL_BLUE_TOKENS` / `POOL_STABLE_TOKENS`.
2. `node scripts/sync-pools.mjs` (или дождаться hourly CI / `gh workflow run sync-pools.yml`).

### Сменить порог TVL или число пулов
`src/pools.js` → `MIN_TVL` / `TOP_N`, затем `node scripts/sync-pools.mjs`.

### Сменить адрес кошелька (Tangem и т.п.)
1. `src/config.js` → `WALLETS[].address` (+ ссылки `sources`).
2. Push → авто-деплой → `gh workflow run sync-portfolio.yml` (или ждать ≤15 мин).
3. Проверить `/api/data` — адрес и портфель.

---

## 8. Если что-то сломалось

| Симптом | Вероятная причина | Что делать |
|---|---|---|
| Все крипто-кошельки ERR `Zerion … 429` | Воркер сам ходит к Zerion / сломан GH-синк | Проверить, что воркер не вызывает `refreshAll`; `gh run list` / `gh workflow run sync-portfolio.yml` |
| Курсы `usdtRub=null`, `totalMcap=null` | GH-синк не прошёл / KV ещё не разошёлся | `gh workflow run sync-portfolio.yml`, подождать ~60с |
| `/api/data` пустой, `snapshot not synced yet` | KV `snapshot` пуст | Запустить `scripts/sync-portfolio.mjs` / workflow |
| `Loading portfolios…` висит | `/dash.js` обрезан (>18880 байт) или ошибка в JS | проверить байт-размер (§3.1), `node --check` |
| `ratesHtml is not defined` | JS2 не загрузился до render | оба `<script>` в `<head>`, см. §3.9 |
| `error 1101` (CPU limit) | тяжёлая работа в Worker'е | вынести в sync-скрипт / CI |
| Пулы пустые/старые | sync-pools не запускался | `gh workflow run sync-pools.yml` / `node scripts/sync-pools.mjs` |
| `/api/refresh` ничего не обновил | Он не синкает портфель (только отдаёт KV) | GH-синк ≤15 мин (крон воркера дёргает workflow_dispatch); проверить `GITHUB_DISPATCH_TOKEN` и `gh run list` |
| Снапшот/история отстают на часы | GitHub `schedule` задерживается / workflow выключен (`disabled_inactivity`) | `gh workflow list`; `gh workflow enable sync-portfolio.yml`; проверить, что крон воркера диспатчит (`GITHUB_DISPATCH_TOKEN` задан) |
| `wrangler whoami` — Not logged in | OAuth wrangler истёк | Деплой через `CLOUDFLARE_API_TOKEN` env (§3.10) |
| Сайт не открывается с Mac без VPN | DNS-блок `workers.dev` | DoH + `--resolve` для проверок (§1) |

---

## 9. Что НЕ делать

- ❌ Не коммить `credentials/` и `HANDOFF.md` (они в `.gitignore` — проверяй `git status`).
- ❌ Не клади значения секретов в код/доки/репо (см. ACCESS.md).
- ❌ Не вызывай Zerion из Worker'а (429 с IP Cloudflare; снапшот испортится).
- ❌ Не используй `https://iss.moex.com` в воркере (526; только `http://`).
- ❌ Не парсь дамп DefiLlama (10.9 MB) в Worker'е — только в sync-скрипте.
- ❌ Не собирай весь HTML дашборда на сервере — только статичная оболочка.
- ❌ Не меняй логику нетто-доната, не поняв зачем она (ARCHITECTURE.md §6).
- ❌ Не убирай ретраи/fallback'и у внешних вызовов.
- ❌ Не уменьшай `TTL_MS` в `rates.js` ниже ~16 мин без причины (иначе воркер затрёт курсы).
