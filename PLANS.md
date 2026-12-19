# 📋 План развития проекта (статус и заметки)

_Обновлено: 2026-12-19._

## Что уже сделано

- **Дашборд портфеля**: https://portfolio.leonidengel.workers.dev
  - Zerion API (ключ в `credentials/zerion-key.txt`); кошельки в `src/config.js` → WALLETS:
    Rabby (`0x8d95…`), Tangem (`0x074AEB6A74Ba6623966a095F7349E187Ebb4AbEb`, изменён 2026-11-04),
    Other assets (AKMMA на MOEX, 20 паёв + ручные активы, ₽; бывший Russian Stocks).
  - Общий donut сверху (нетто: DeFi за вычетом долга), активы, курсы, F&G, история, DeBank/Krystal.
  - Рендер в браузере: worker отдаёт статичную оболочку (`src/dashboard.js` → `/dash.js`, `/dash2.js`),
    браузер тянет `/api/data`, `/api/rates`, `/api/history` из KV.
  - Ручные активы в Other assets: ➕ Add asset (название + стоимость ₽) / ✕ удалить
    (KV `manual`, `/api/manual`; `updateSnapshotRF` сразу обновляет снапшот).
- **Full Portfolio** (нижний блок в паре с Russian Instruments): стоимость портфеля, изменение и
  график за 30 дней (`/api/history` прореживается до ≤200 точек) + инфографика Own funds / Borrowed
  (свои vs заёмные средства, % и суммы); история теперь пишет `mcap`
  (исправлен неверный KV-ключ `rates` в `saveHistoryPoint`).
- **Внешний синк портфеля** (2026-12-19): `scripts/sync-portfolio.mjs` + `.github/workflows/sync-portfolio.yml`,
  cron `*/15`. Причина: с egress-IP Cloudflare Zerion отдаёт 429 (`freeorgip`), CoinGecko — 429.
  С IP GitHub Actions всё работает. Скрипт пишет `snapshot`, `rates`, `history`, `rf` в KV через REST API.
  Воркер к Zerion больше не ходит. Крон воркера (`*/15`) дёргает `sync-portfolio.yml`
  и `sync-pools.yml` (если кэш пулов старше ~55 мин) через `workflow_dispatch`
  (`GITHUB_DISPATCH_TOKEN`), плюс `ensureRF` (MOEX по HTTP) — потому что GitHub `schedule`
  сильно задерживается.
- **Горячие пулы**: https://portfolio.leonidengel.workers.dev/pools
  - LP-пары из watchlist (`src/config.js` → POOL_*_TOKENS), топ-50 в категориях
    best blue-chip / stable / fix, APY-окна 24ч/7–180 дней (DefiLlama chart).
  - Обновляет `scripts/sync-pools.mjs` (GitHub Actions `17 * * * *` / вручную) → KV.
- **Курсы и рынок**: CoinGecko (+ fallback Coinbase, CBR, CoinLore, alternative.me);
  TTL 20 мин; `totalMcap` + круговой Fear & Greed в блоке Markets. MOEX-курсы (USD/RUB)
  убраны из `rates.js` (не нужны, лишние запросы).
- **РФ-инструменты (бэкенд + UI)**: `/api/rf` (8 бумаг: SBER, GAZP, LKOH, YDEX, ROSN, ОФЗ 26207,
  2xEQT, 2xOFZ); MOEX по HTTP; кэш KV `rf`. UI — блок «Russian Instruments» на дашборде
  (таблица по группам Stocks/Bonds/Funds: цена, 1D, капа / YTM+купон+погашение / 1M+1Y;
  рендер в `DASHBOARD_JS3` → `rfHtml()`; блок в нижней сетке рядом с Full Portfolio).
  Для облигаций добавлен `changePct` (`LASTCHANGEPRCNT`).
- **Лендинг-заглушка**: https://lp.leonidengel.workers.dev (`lp/src/index.js`) — не развивается.
- **CI/CD**: `deploy-worker.yml` (push→deploy), `sync-portfolio.yml`, `sync-pools.yml`;
  секреты GitHub: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ZERION_API_KEY`.
- **Документация**: `about-project/` (актуальная), корневые README/STRUCTURE/PLANS, `HANDOFF.md` (секретный).

## Известные ограничения / состояние внешних API (2026-12-19)

- **Workers free**: 10 мс CPU/запрос, ответ ~18.9 KB (в байтах). Обходы встроены:
  клиентский рендер, чанкинг, внешние синки. При нехватке — Workers Paid $5/мес.
- **Zerion** (developer, free): 2000 запросов/сутки, 3/сек, **`freeorgip`** — с общих IP
  Cloudflare бесплатные организации получают 429 → запросы только из CI/Mac.
- **MOEX ISS**: HTTPS-сертификат «Russian Trusted Sub CA» → 526 у Cloudflare; **только HTTP**.
- **CoinGecko** с IP Cloudflare — 429; **Coinpaprika** — 402 payment_required;
  fallback mcap — **CoinLore** (200).
- **KV eventual consistency** — до ~60 сек после записи.
- **DNS-блок `workers.dev`** на сети Mac — для проверок DoH + `--resolve`.
- **GitHub Actions `schedule`** задерживается (часы вместо минут), а после 60 дней без
  коммитов GitHub выключает расписание (`disabled_inactivity`, так было с `Sync Pools`).
  Поэтому синк дёргается из крона воркера (`GITHUB_DISPATCH_TOKEN` + `workflow_dispatch`).
- Деплой вручную — только с API-токеном (OAuth wrangler протух 2026-08-01);
  штатно — push в `main` → `deploy-worker.yml`.

## Памятка по деплою

```bash
cd /Users/leonidengel/Downloads/projects/portfolio

# worker portfolio
CLOUDFLARE_API_TOKEN="$(cat credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b npx wrangler deploy

# worker lp
cd lp && CLOUDFLARE_API_TOKEN="$(cat ../credentials/cloudflare-token.txt)" \
CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b npx wrangler deploy

# синки
node scripts/sync-portfolio.mjs   # с env ZERION_API_KEY, CLOUDFLARE_API_TOKEN/ACCOUNT_ID
node scripts/sync-pools.mjs       # с env CLOUDFLARE_API_TOKEN/ACCOUNT_ID
# или через CI: gh workflow run sync-portfolio.yml / sync-pools.yml
```

Подробности — в `about-project/`.
