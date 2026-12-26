# 📋 План развития проекта (статус и заметки)

_Обновлено: 2026-12-19._

## Что уже сделано

- **Дашборд портфеля**: https://portfolio.leonidengel.workers.dev
  - Zerion API (ключ в `credentials/zerion-key.txt`); кошельки в `src/config.js` → WALLETS:
    Rabby (`0x8d95…`), Tangem (`0x074AEB6A74Ba6623966a095F7349E187Ebb4AbEb`, изменён 2026-11-04),
    Other assets (ручные активы, ₽; бывший Russian Stocks; AKMMA и MOEX удалены 2026-12-25).
  - В левом верхнем кубике под графиком — высокая полоса: свои средства (синие) → из них в DeFi (светло-синие) → заём (голубые); подписи Own / Own in DeFi / Borrowed и суммы внутри сегментов, над полосой — Total own funds / Borrowed; активы, курсы, виджеты, история, DeBank/Krystal.
  - Рендер в браузере: worker отдаёт статичную оболочку (`src/dashboard.js` → `/dash.js`, `/dash2.js`),
    браузер тянет `/api/data`, `/api/rates`, `/api/history` из KV.
  - Ручные активы в Other assets: ➕ Add asset (название + стоимость ₽) / ✕ удалить
    (KV `manual`, `/api/manual`; `updateSnapshotRF` сразу обновляет снапшот). У каждого актива
    галочка `enabled` (PATCH `/api/manual`): снятая — актив виден, но не входит в итог/донат.
- **Full Portfolio** (левый верхний кубик, сверху; под ним — итог и полоса состава портфеля): стоимость портфеля и изменение за период (график убран по запросу; дневная история KV `historyDaily`, ~400 дней; `/api/history?days=365` прореживается до ≤200 точек); история теперь пишет `mcap`
  (исправлен неверный KV-ключ `rates` в `saveHistoryPoint`). Донат и отдельная полоса Funds structure объединены
  в одну высокую полосу состава портфеля в левом верхнем кубике под цифрами (`portfolioBarHtml` в `/dash2.js`):
  Own (#2563eb) / Own in DeFi (#60a5fa) / Borrowed (#bfdbfe): над полосой — Total own funds / Borrowed, подписи и суммы — внутри сегментов (перенос в 2 строки; у сегментов <6% — только title).
  Дубль общей суммы и 24h-изменения внизу левого кубика убран.
- **Total M.Cap**: в `rates` добавлен `mcapSource` (coingecko/coinpaprika/coinlore); в историю mcap
  пишется только при `mcapSource=coingecko` — fallback CoinLore (~3.5% ниже) больше не ломает
  график и 24h change; старые аномалии mcap в истории обнулены.
- **Внешний синк портфеля** (2026-12-19): `scripts/sync-portfolio.mjs` + `.github/workflows/sync-portfolio.yml`,
  cron `*/15`. Причина: с egress-IP Cloudflare Zerion отдаёт 429 (`freeorgip`), CoinGecko — 429.
  С IP GitHub Actions всё работает. Скрипт пишет `snapshot`, `rates`, `history`, `rf` в KV через REST API.
  Воркер к Zerion больше не ходит. Крон воркера (`*/15`) дёргает `sync-portfolio.yml`
  и `sync-pools.yml` (если кэш пулов старше ~55 мин) через `workflow_dispatch`
  (`GITHUB_DISPATCH_TOKEN`) — потому что GitHub `schedule` сильно задерживается. Кнопка Refresh ждёт
  завершения синка (опрос `/api/data` до ~75 сек), затем перезагружает страницу.
- **Горячие пулы**: https://portfolio.leonidengel.workers.dev/pools
  - LP-пары из watchlist (`src/config.js` → POOL_*_TOKENS), топ-50 в категориях
    best blue-chip / stable / fix, APY-окна 24ч/7–180 дней (DefiLlama chart).
  - Обновляет `scripts/sync-pools.mjs` (GitHub Actions `17 * * * *` / вручную) → KV.
- **Курсы и рынок**: CoinGecko (+ fallback Coinbase, CoinLore, alternative.me) + USD ЦБ РФ (cbr-xml-daily.ru);
  TTL 20 мин; в Markets — виджеты в стиле Dropstab: Total M.Cap (значение, 24h change, график 7д) и Fear Index (сверху первые два), затем USD по ЦБ РФ, BTC, ETH и USDT→₽ (курс, 24h change, недельный график, KV `coinCharts` + `/api/charts`, `usdt` в ₽); USDC убран.
  USDT→₽ берётся с BestChange (лучший курс из таблицы USDT BEP20→Сбербанк, `usdtSource=bestchange`,
  фолбэк — средневзвешенный курс / CoinGecko); график USDT масштабируется к курсу BestChange (`usdtScale`, пересчёт при каждом синке)
  (1 точка/UTC-день, cap 400, для годового графика); `saveHistoryPoint` пишет точку только если все кошельки `ok` и total>0,
  пропускает скачки >35% за <2ч (защита от частичных сбоев); `/api/history` фильтрует нулевые
  точки. Старая история в KV очищена от 1687 битых точек (нули 3–19.12 и провалы частичных
  сбоев 20–21.11 / 29.11 / 11.12).
- **Лендинг-заглушка**: https://lp.leonidengel.workers.dev (`lp/src/index.js`) — не развивается.
- **CI/CD**: `deploy-worker.yml` (push→deploy), `sync-portfolio.yml`, `sync-pools.yml`;
  секреты GitHub: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ZERION_API_KEY`.
- **Документация**: `about-project/` (актуальная), корневые README/STRUCTURE/PLANS, `HANDOFF.md` (секретный).

## Известные ограничения / состояние внешних API (2026-12-19)

- **Workers free**: 10 мс CPU/запрос, ответ ~18.9 KB (в байтах). Обходы встроены:
  клиентский рендер, чанкинг, внешние синки. При нехватке — Workers Paid $5/мес.
- **Zerion** (developer, free): 2000 запросов/сутки, 3/сек, **`freeorgip`** — с общих IP
  Cloudflare бесплатные организации получают 429 → запросы только из CI/Mac.
- **MOEX**: не используется — AKMMA и MOEX-курсы удалены (2026-12-25).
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
