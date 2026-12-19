# 📋 План развития проекта (статус и заметки)

_Обновлено: 2026-12-19._

## Что уже сделано

- **Дашборд портфеля**: https://portfolio.leonidengel.workers.dev
  - Zerion API (ключ в `credentials/zerion-key.txt`); кошельки в `src/config.js` → WALLETS:
    Rabby (`0x8d95…`), Tangem (`0x074AEB6A74Ba6623966a095F7349E187Ebb4AbEb`, изменён 2026-11-04),
    Russian Stocks (MOEX, 20 паёв AKMMA, ₽).
  - Общий donut сверху (нетто: DeFi за вычетом долга), активы, курсы, F&G, история, DeBank/Krystal.
  - Рендер в браузере: worker отдаёт статичную оболочку (`src/dashboard.js` → `/dash.js`, `/dash2.js`),
    браузер тянет `/api/data`, `/api/rates`, `/api/history` из KV.
  - Ручные активы в Russian Stocks: ➕ Add asset / ✕ удалить (KV `manual`, `/api/manual`).
- **Внешний синк портфеля** (2026-12-19): `scripts/sync-portfolio.mjs` + `.github/workflows/sync-portfolio.yml`,
  cron `*/15`. Причина: с egress-IP Cloudflare Zerion отдаёт 429 (`freeorgip`), CoinGecko — 429.
  С IP GitHub Actions всё работает. Скрипт пишет `snapshot`, `rates`, `history`, `rf` в KV через REST API.
  Воркер к Zerion больше не ходит; крон воркера только `ensureRF` (MOEX по HTTP).
- **Горячие пулы**: https://portfolio.leonidengel.workers.dev/pools
  - LP-пары из watchlist (`src/config.js` → POOL_*_TOKENS), топ-50 в категориях
    best blue-chip / stable / fix, APY-окна 24ч/7–180 дней (DefiLlama chart).
  - Обновляет `scripts/sync-pools.mjs` (GitHub Actions `17 * * * *` / вручную) → KV.
- **Курсы и рынок**: CoinGecko (+ fallback Coinbase, MOEX HTTP, CBR, CoinLore, alternative.me);
  TTL 20 мин; `totalMcap` + круговой Fear & Greed в блоке Markets.
- **РФ-инструменты (бэкенд)**: `/api/rf` (8 бумаг: SBER, GAZP, LKOH, YDEX, ROSN, ОФЗ 26207,
  2xEQT, 2xOFZ); MOEX по HTTP; кэш KV `rf`. UI пока нет.
- **Лендинг-заглушка**: https://lp.leonidengel.workers.dev (`lp/src/index.js`).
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
- Деплой вручную — только с API-токеном (OAuth wrangler протух 2026-08-01).

## Открытые задачи (в порядке)

1. **UI для РФ-инструментов** — бэкенд `/api/rf` готов; показать акции/облигации/паи
   (табличка/карточки) на сайте.
2. **Лендинг** — наполнить контентом: о проекте, стратегия, ключевые цифры, контакты
   (сейчас заглушка в `lp/src/index.js`).
3. *(Опционально)* `GITHUB_DISPATCH_TOKEN` — fine-grained PAT (Actions: write) как
   Worker-secret, чтобы кнопка Refresh запускала GH-синк мгновенно (код в `/api/refresh` готов).
4. **Доступность без VPN (Beget)** — исследование проведено (см. `HANDOFF.md` §9):
   бесплатный Beget подходит только как «витрина» (PHP/Python, без cron/SSH/Node,
   исходящий только 80-й порт, SSL ненадёжен); браузер должен получать и HTML, и JSON
   с Beget (иначе workers.dev DNS-блокируется в РФ). Варианты: A) push-мост из CI/Cloudflare
   на Beget, B) весь синк в GH Actions + файлы на Beget по FTP, C) платный Beget (~165–420 ₽/мес).

## Памятка по деплою

```bash
cd /Users/leonidengel/Downloads/projects/portfolio.engels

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
