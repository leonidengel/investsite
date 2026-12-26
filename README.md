# 📊 Investsite — проект «Инвест-портфель»

Сайт-дашборд инвест-портфеля на Cloudflare Workers (бесплатный тариф).
Показывает в реальном времени портфели двух крипто-кошельков (Rabby, Tangem) + синтетический
кошелёк «Other assets» (ручные активы) + страницу «Горячие пулы» + лендинг-заглушку.

**Деплой:** Cloudflare Workers · **Репозиторий:** https://github.com/leonidengel/investsite (публичный)

---

## Сайты

| Сайт | URL | Что это |
|---|---|---|
| Дашборд портфеля | https://portfolio.leonidengel.workers.dev | состав портфеля (высокая сегментированная полоса по секторам), активы, курсы, виджеты, история, кнопки DeBank/Krystal |
| Горячие пулы | https://portfolio.leonidengel.workers.dev/pools | топ-50 в категориях Blue-chip / Stable / Fix, APY за окна 24ч/7–180 дней |
| Лендинг (заглушка) | https://lp.leonidengel.workers.dev | заглушка (не развивается) |

---

## Как это работает (кратко)

- **Worker — тонкий слой:** отдаёт статичную HTML-оболочку и JSON из KV.
  Браузер сам рендерит дашборд (`/dash.js` + `/dash2.js`). Причина — лимиты
  бесплатного тарифа: 10 мс CPU/запрос и ~18.9 KB на ответ.
- **Внешние синки в GitHub Actions** (тяжёлая работа и API, режущие IP Cloudflare):
  - `scripts/sync-portfolio.mjs` (`*/15`, триггерит крон воркера): Zerion (портфели 2 кошельков) +
    Other assets (ручные активы) + история стоимости + курсы → KV.
  - `scripts/sync-pools.mjs` (раз в час, триггерит крон воркера): дамп DefiLlama (10.9 MB) →
    классификация пулов → средние APY → HTML/JSON в KV.
- **Крон Worker'а** (`*/15`): дёргает `sync-portfolio.yml` (`workflow_dispatch` по секрету
  `GITHUB_DISPATCH_TOKEN`, т.к. GitHub `schedule` сильно задерживается), `sync-pools.yml`
  (если кэш пулов старше ~55 мин).
- **Почему Zerion/CoinGecko не в воркере:** с egress-IP Cloudflare Zerion отдаёт
  `429 Too many free organizations` (лимит `freeorgip`), CoinGecko — `429 Rate Limit`.
  С IP GitHub Actions они работают (200).
- **Кнопка Refresh (`/api/refresh`)** возвращает текущий snapshot из KV (свежесть ≤15 мин);
  Worker-секрет `GITHUB_DISPATCH_TOKEN` задан — запускает GH-синк сразу; кнопка показывает «Refreshing…»
  и опрашивает `/api/data` до ~75 сек, затем перезагружает страницу уже со свежим снапшотом.
- **Верхний ряд:** два отдельных кубика (карточки) одинаковой ширины — слева `Full Portfolio` (итог/статистика и полоса состава портфеля, без графика) | справа `Markets` (6 виджетов, по 3 в ряд; на мобильных — по 2). Ниже — 3 карточки кошельков.
  Markets: виджеты в стиле Dropstab — **Total M.Cap** (значение, изменение за 24ч, график по
  истории mcap), **Fear Index** (статус, таймер, кольцо, 24h/7d ago), **Bitcoin**, **Ethereum**, **USD по ЦБ РФ**
  и **USDT по BC** (курс, изменение за 24ч, недельный график из `/api/charts`). USDC убран. Full Portfolio: стоимость портфеля и изменение за период (без графика) по данным `/api/history?days=365`
  (дневная история `historyDaily`, ≤400 дней; сырые 15-мин точки `history` ~41 день — для коротких окон;
  ответ прореживается до ≤200 точек).
  Ниже — одна высокая полоса: свои средства (синие) → из них в DeFi (светло-синие) → заём (голубые),
  над полосой — строка Total own funds: <сумма>$ · <процент> / Borrowed: <сумма>$ · <процент>; подписи и суммы — прямо внутри сегментов полосы (при нехватке места переносятся в 2 строки, у мелких сегментов — только title).

---

## Кошельки (`src/config.js` → WALLETS)

- **Rabby wallet**: `0x8d957ca626df9280dc0662f39fc76d4f250ae2f1` — источники: DeBank, Krystal
- **Tangem wallet**: `0x074AEB6A74Ba6623966a095F7349E187Ebb4AbEb` — источник: DeBank
  (адрес изменён 2026-11-04; старый `0x374d…577b` больше не отслеживается)
- **Other assets** (бывший Russian Stocks): синтетический кошелёк в ₽ — только ручные активы
  (название + стоимость ₽). В карточке — ➕ Add asset и ✕ для удаления.
  AKMMA и MOEX удалены (2026-12-25).

---

## Курсы, F&G, история

- Верхний ряд: **Markets** (виджеты Total M.Cap, Fear Index, Bitcoin, Ethereum, USD по ЦБ РФ, USDT по BC) |
  **верхний ряд** Full Portfolio (+ полоса состава) + Markets.
- Источники: CoinGecko (BTC/ETH/USDT, mcap, недельные графики), **BestChange** (USDT→₽ — лучший курс
  из таблицы USDT BEP20→Сбербанк, фолбэк — средневзвешенный/CoinGecko), Coinbase (fallback BTC/ETH),
  cbr-xml-daily.ru (курс USD ЦБ РФ + архив по дням для графика), alternative.me (F&G), CoinLore (fallback mcap).
  Кэш — KV `rates`/`coinCharts` (TTL 20 мин / 55 мин), обновляет GH-синк.
- **Нетто-состав:** DeFi показывается за вычетом долга; «All wallets» = сумма сегментов полосы;
  долг — отдельной красной строкой.
- **История:** GH-синк пишет точку `{t,total,mcap}` в KV `history` каждые ~15 мин (cap 4000).

---

## Быстрый старт

```bash
cd /Users/leonidengel/Downloads/projects/portfolio

# проверка синтаксиса
for f in src/*.js scripts/*.mjs; do node --check "$f" || echo "BROKEN: $f"; done

# деплой (API-токен; OAuth wrangler протух)
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b npx wrangler deploy

# синк портфеля/курсов локально
ZERION_API_KEY="$(cat credentials/zerion-key.txt)" \
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b node scripts/sync-portfolio.mjs

# синк пулов
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b node scripts/sync-pools.mjs
```

---

## Документация

- **`about-project/`** — развёрнутая документация: `HANDBOOK.md`, `ARCHITECTURE.md`, `ACCESS.md`.
- **`HANDOFF.md`** — всё в одном файле, включая секреты (**в .gitignore, не коммитить**).
- `STRUCTURE.md` — структура файлов. `PLANS.md` — статус и планы.

Доступы и ключи: `credentials/` (в `.gitignore`) → `about-project/ACCESS.md`.
