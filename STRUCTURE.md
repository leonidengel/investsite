# 🗂 Структура проекта investsite

```
portfolio/
├── README.md                    ← обзор проекта, сайты, быстрый старт
├── STRUCTURE.md                 ← этот файл
├── PLANS.md                     ← статус и планы
├── HANDOFF.md                   ← ⚠️ всё в одном файле + секреты (в .gitignore, НЕ коммитить)
├── .gitignore                   ← исключает credentials/, HANDOFF.md, служебное
│
├── credentials/                 ← ВСЕ ключи и доступы (см. README внутри; в .gitignore)
│   ├── README.md                ← индекс доступов
│   ├── zerion-key.txt           ← API-ключ Zerion (рабочий)
│   ├── cloudflare-token.txt     ← API-токен Cloudflare (РАБОЧИЙ для deploy/KV REST)
│   └── wrangler/
│       └── config/
│           └── default.toml     ← OAuth-креды wrangler (ПРОТУХЛИ 2026-08-01)
│
├── about-project/               ← развёрнутая документация (актуальнее всего)
│   ├── README.md                ← индекс / с чего начать
│   ├── ARCHITECTURE.md          ← устройство, потоки данных, KV, endpoints, внешние API
│   ├── HANDBOOK.md              ← практическое руководство, ловушки, тесты, деплой
│   └── ACCESS.md                ← доступы, секреты, безопасность
│
├── wrangler.toml                ← конфиг worker «portfolio»: main=src/index.js,
│                                    cron */15 (только ensureRF), KV DATA
├── src/
│   ├── index.js                 ← Worker: роуты (/ , /pools, /api/*), refreshAll, ensureRF,
│   │                              dispatchWorkflow/ensurePools (крон дёргает GH-синки),
│   │                              getSnapshot; к Zerion/CoinGecko НЕ ходит
│   ├── dashboard.js             ← HTML-оболочка + /dash.js + /dash2.js + /dash3.js (клиентский рендер)
│   ├── config.js                ← WALLETS (Rabby/Tangem) + RF_WALLET «Other assets», RF_WATCHLIST,
│   │                              POOL_BLUE/STABLE_TOKENS, сети, палитра
│   ├── pools.js                 ← логика пулов для sync-pools: классификация, средние APY, рендер
│   ├── rates.js                 ← курсы (CoinGecko/Coinbase/CBR/F&G) + mcap
│   │                              (CoinGecko/Coinpaprika/CoinLore), TTL 20 мин
│   └── rf.js                    ← РФ-инструменты: MOEX ISS по HTTP, per-security,
│                                  rfWalletSnapshot() — кошелёк Other assets (₽): AKMMA + manual
│
├── scripts/
│   ├── sync-portfolio.mjs       ← ВНЕШНИЙ синк (GH Actions */15): Zerion + РФ-кошелёк +
│   │                              ручные + история + курсы → KV через Cloudflare REST API
│   └── sync-pools.mjs           ← ВНЕШНИЙ синк пулов (GH Actions hourly): DefiLlama → KV
│                                  (wrangler kv key put --remote)
│
├── .github/workflows/
│   ├── deploy-worker.yml        ← push в main → npx wrangler deploy
│   ├── sync-portfolio.yml       ← cron */15 + dispatch → node scripts/sync-portfolio.mjs
│   └── sync-pools.yml           ← cron 17 * * * * + push + dispatch → node scripts/sync-pools.mjs
│
├── lp/                          ← отдельный worker «lp» (лендинг-заглушка)
│   ├── wrangler.toml
│   └── src/index.js             ← статичная заглушка (светлая тема)
│
├── .sync-out/                   ← локальный вывод sync-pools (в .gitignore, генерируется заново)
└── .wrangler/                   ← локальный кэш wrangler (в .gitignore)
```

## Замечания

- **Два независимых worker'а** (`portfolio` и `lp`) — свои `wrangler.toml`, деплоятся отдельно.
  `portfolio` деплоится автоматически из CI, `lp` — вручную.
- **Бесплатный тариф Workers = 10 мс CPU/запрос + лимит ответа ~18.9 KB.**
  Поэтому:
  - дашборд рендерится в браузере: HTML-оболочка + `/dash.js` + `/dash2.js`;
  - пулы рендерит внешний скрипт `sync-pools.mjs`, worker отдаёт оболочку `/pools`
    и `/api/pools?cat=` по категориям;
  - портфель/историю/курсы считает внешний скрипт `sync-portfolio.mjs` (GH Actions),
    т.к. с IP Cloudflare Zerion и CoinGecko отдают 429; worker только читает KV;
  - история портфеля — точка в KV каждые ~15 мин (пишет sync-portfolio);
  - РФ-watchlist — маленький, воркер обновляет сам (`ensureRF`, MOEX по HTTP).
- **MOEX — только по HTTP** (`http://iss.moex.com/iss`): HTTPS-сертификат
  «Russian Trusted Sub CA» не доверяется Cloudflare (526).
- **Кэш/служебное** (`.wrangler/`, `.sync-out/`, `.DS_Store`, `.shots-*`) — в `.gitignore`.
- Секреты — `credentials/` и `HANDOFF.md` — в `.gitignore`, в репо не попадают.
