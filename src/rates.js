// src/rates.js — курсы валют и индекс страха и жадности для верхнего блока дашборда.
// Источники (без ключей):
//   - CoinGecko: BTC/ETH в USD и USDT→RUB одним запросом
//     (BestChange API недоступен публично — таймаут/геоблок; пары USDT/RUB
//      удалены на Binance/Bybit/OKX/KuCoin/MEXC/WhiteBIT)
//   - Fallback BTC/ETH: Coinbase spot (работает, без ключа)
//   - alternative.me: индекс страха и жадности
// Кэш в KV (rates) обновляет внешний синк (scripts/sync-portfolio.mjs); /api/rates
// отдаёт кэш, пока он свежий (< 20 мин), иначе пробует обновить fallback-источниками.

const KV_KEY = "rates";
// Курсы обновляет внешний синк (scripts/sync-portfolio.mjs, раз в 15 мин, с IP GitHub-раннера,
// где CoinGecko доступен). С IP Cloudflare CoinGecko отдаёт 429, поэтому TTL > 15 мин —
// воркер отдаёт курсы из KV и не перезаписывает их неполными fallback-данными.
const TTL_MS = 20 * 60 * 1000;

const UA = { "User-Agent": "Mozilla/5.0 (compatible; investsite/1.0)", Accept: "application/json" };

// fetch с ретраями на 429/5xx (CoinGecko любит рейт-лимитить)
async function fetchRetry(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: UA }).catch(() => null);
    if (r && (r.status === 200 || r.status === 404)) return r;
    // 4xx (кроме 429) — постоянная ошибка (402/403 и т.п.), ретраить смысла нет
    if (r && r.status >= 400 && r.status < 500 && r.status !== 429) return null;
    if (i < tries - 1) await new Promise((res) => setTimeout(res, 800 * (i + 1)));
  }
  return null;
}

// BTC/ETH в USD + USDT/USDC→₽: CoinGecko, при неудаче BTC/ETH — Coinbase spot.
async function fetchPx() {
  const cg = await fetchRetry("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether&vs_currencies=usd,rub");
  let btcUsd = null, ethUsd = null, usdtRub = null;
  if (cg) {
    try {
      const j = await cg.json();
      btcUsd = j.bitcoin?.usd ?? null;
      ethUsd = j.ethereum?.usd ?? null;
      usdtRub = j.tether?.rub ?? null;
    } catch (e) {}
  }
  if (btcUsd == null || ethUsd == null) {
    const cb = await fetchRetry("https://api.coinbase.com/v2/prices/BTC-USD/spot");
    if (cb) {
      try { const j = await cb.json(); if (j.data?.amount) btcUsd = Number(j.data.amount); } catch (e) {}
    }
    const ce = await fetchRetry("https://api.coinbase.com/v2/prices/ETH-USD/spot");
    if (ce) {
      try { const j = await ce.json(); if (j.data?.amount) ethUsd = Number(j.data.amount); } catch (e) {}
    }
  }
  return { btcUsd, ethUsd, usdtRub };
}

// Общая капитализация крипторынка: CoinGecko /global, при неудаче — Coinpaprika,
// затем CoinLore. Возвращаем значение + источник: CoinLore систематически ниже
// CoinGecko (~3.5%), поэтому в историю графика пишем только основной источник.
export async function fetchMcap() {
  const r = await fetchRetry("https://api.coingecko.com/api/v3/global");
  if (r) {
    try {
      const j = await r.json();
      const usd = j.data?.total_market_cap?.usd;
      if (usd != null) return { value: Math.round(usd), source: "coingecko" };
    } catch (e) {}
  }
  const p = await fetchRetry("https://api.coinpaprika.com/v1/global");
  if (p) {
    try {
      const j = await p.json();
      if (j.market_cap_usd != null) return { value: Math.round(j.market_cap_usd), source: "coinpaprika" };
    } catch (e) {}
  }
  // Fallback 2: CoinLore (Coinpaprika отдаёт 402 payment_required с IP Cloudflare)
  const cl = await fetchRetry("https://api.coinlore.net/api/global/");
  if (cl) {
    try {
      const j = await cl.json();
      const usd = (Array.isArray(j) ? j[0] : j)?.total_mcap;
      if (usd != null) return { value: Math.round(usd), source: "coinlore" };
    } catch (e) {}
  }
  return { value: null, source: null };
}

// Ближайшее к «N секунд назад» значение из истории F&G (alternative.me отдаёт дни)
function fngAgo(arr, agoSec) {
  if (!arr || !arr.length) return null;
  const now = Math.floor(Date.now() / 1000);
  let best = null;
  for (const x of arr) {
    const t = Number(x.timestamp);
    if (!t) continue;
    const d = Math.abs(now - t - agoSec);
    if (!best || d < best.d) best = { d, v: Number(x.value) };
  }
  return best && Number.isFinite(best.v) ? best.v : null;
}

// Курс USD ЦБ РФ (cbr-xml-daily.ru — зеркало ЦБ, без ключа): текущий + предыдущий
// (Previous — для изменения за день в виджете "$ USD (CBR)").
async function fetchCbrUsd() {
  const r = await fetchRetry("https://www.cbr-xml-daily.ru/daily_json.js");
  if (!r) return { usdRub: null, usdRubPrev: null };
  try {
    const j = await r.json();
    const v = j.Valute && j.Valute.USD;
    return {
      usdRub: v && v.Value != null ? Number(v.Value) : null,
      usdRubPrev: v && v.Previous != null ? Number(v.Previous) : null,
    };
  } catch (e) {
    return { usdRub: null, usdRubPrev: null };
  }
}

export async function fetchRates() {
  const [px, fng, mcap, cbr] = await Promise.all([
    fetchPx(),
    fetchRetry("https://api.alternative.me/fng/?limit=10"), // текущее + история на неделю
    fetchMcap(),
    fetchCbrUsd(),
  ]);
  const arr = fng ? ((await fng.json().catch(() => ({})))?.data || []) : [];
  const d = arr[0] || null;
  return {
    btcUsd: px.btcUsd ?? null,
    ethUsd: px.ethUsd ?? null,
    usdtRub: px.usdtRub ?? null, // USDT → ₽ (виджет Markets и РФ-конвертация)
    usdRub: cbr.usdRub ?? null,  // курс USD ЦБ РФ (виджет "$ USD (CBR)")
    usdRubPrev: cbr.usdRubPrev ?? null,
    totalMcap: mcap.value ?? null,       // общая капитализация, $
    mcapSource: mcap.source ?? null,     // "coingecko" | "coinpaprika" | "coinlore"
    fng: d ? Number(d.value) : null,
    fngLabel: d ? d.value_classification : null,
    fng24h: fngAgo(arr, 86400),  // Fear Index 24h ago
    fng7d: fngAgo(arr, 7 * 86400), // Fear Index 7d ago
    updatedAt: new Date().toISOString(),
  };
}

// Курс USDT→₽ с BestChange (направление USDT BEP20 → Сбербанк RUB): берём
// ЛУЧШИЙ курс из таблицы обменников (максимум в колонке «RUB Сбербанк»).
// Фолбэк — «Средневзвешенный курс обмена», если таблица не распарсилась.
// Страница ~690 КБ (windows-1251) — тянем только из GH-синка, не воркером.
export function parseBestChangeHtml(html) {
  const s = String(html || "");
  const re = /<td[^>]*class="[^"]*\bbi\b[^"]*"[^>]*>\s*([0-9]+[.,][0-9]+)\s*<small[^>]*>RUB Сбербанк/gi;
  let m, best = null;
  while ((m = re.exec(s))) {
    const v = parseFloat(m[1].replace(",", "."));
    if (Number.isFinite(v) && v > 0 && (best == null || v > best)) best = v;
  }
  if (best != null) return best;
  const w = s.match(/Средневзвешенный курс обмена[^0-9]{0,160}([0-9]+[.,][0-9]+)/);
  if (!w) return null;
  const v = parseFloat(w[1].replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
}
export async function fetchBestChangeUsdt() {
  try {
    const r = await fetch("https://www.bestchange.ru/tether-bep20-to-sberbank.html", {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; investsite/1.0)" },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    return parseBestChangeHtml(new TextDecoder("windows-1251").decode(buf));
  } catch (e) {
    return null;
  }
}

export async function refreshRates(env, opts = {}) {
  const rates = await fetchRates();
  rates.usdtSource = rates.usdtRub != null ? "coingecko" : null;
  if (opts.withBestChange) {
    const best = await fetchBestChangeUsdt();
    if (best != null) {
      rates.usdtCgRub = rates.usdtRub ?? null; // CoinGecko USDT/RUB (для масштаба графика)
      rates.usdtBestchange = best;
      rates.usdtRub = best;
      rates.usdtSource = "bestchange";
    }
  }
  await env.DATA.put(KV_KEY, JSON.stringify(rates));
  return rates;
}

// Недельные графики BTC/ETH (USD) и USDT→₽ (RUB) из CoinGecko market_chart.
// Кэш в KV coinCharts ~55 мин (3 запроса в час). Формат: [[t, price], ...].
export async function refreshCoinCharts(env) {
  // Желаемый масштаб USDT-графика: текущий курс (BestChange) / CoinGecko USDT/RUB.
  // Форма графика та же, последняя точка совпадает с курсом в виджете.
  let scale = 1;
  try {
    const rawRates = await env.DATA.get(KV_KEY);
    if (rawRates) {
      const rr = JSON.parse(rawRates);
      if (rr.usdtSource === "bestchange" && rr.usdtRub && rr.usdtCgRub) {
        const k = rr.usdtRub / rr.usdtCgRub;
        if (k > 0.9 && k < 1.1) scale = k;
      }
    }
  } catch (e) {}
  try {
    const raw = await env.DATA.get("coinCharts");
    if (raw) {
      const cached = JSON.parse(raw);
      if (cached.usdt && cached.usdt.length && cached.usdtScale && cached.usdCbr && cached.usdCbr.length &&
          Date.now() - new Date(cached.updatedAt).getTime() < 55 * 60 * 1000) {
        // Курс BestChange мог сдвинуться — пересчитываем масштаб без запроса к CoinGecko
        if (scale !== 1 && Math.abs(scale - cached.usdtScale) > 0.0005) {
          const f = scale / cached.usdtScale;
          cached.usdt = cached.usdt.map((p) => [p[0], +(p[1] * f).toFixed(2)]);
          cached.usdtScale = scale;
          await env.DATA.put("coinCharts", JSON.stringify(cached));
        }
        return cached;
      }
    }
  } catch (e) {}
  const getSeries = async (id, vs) => {
    const r = await fetchRetry(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=${vs || "usd"}&days=7`);
    if (!r) return [];
    try {
      const j = await r.json();
      return (j.prices || [])
        .map((p) => [Math.round(Number(p[0])), +Number(p[1]).toFixed(2)])
        .filter((p) => Number.isFinite(p[1]));
    } catch (e) {
      return [];
    }
  };
  // Курс USD ЦБ РФ по дням (архив cbr-xml-daily.ru за 7 дней + сегодняшний) — для графика виджета
  const getCbrSeries = async () => {
    const pts = [];
    const today = new Date();
    for (let back = 7; back >= 1; back--) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - back));
      const ymd = d.toISOString().slice(0, 10).split("-");
      const r = await fetchRetry(`https://www.cbr-xml-daily.ru/archive/${ymd[0]}/${ymd[1]}/${ymd[2]}/daily_json.js`);
      if (!r) continue;
      try {
        const j = await r.json();
        const v = j.Valute && j.Valute.USD && j.Valute.USD.Value;
        if (v != null) pts.push([d.getTime() + 12 * 3600 * 1000, +Number(v).toFixed(4)]);
      } catch (e) {}
    }
    const rc = await fetchRetry("https://www.cbr-xml-daily.ru/daily_json.js");
    if (rc) {
      try {
        const j = await rc.json();
        const v = j.Valute && j.Valute.USD && j.Valute.USD.Value;
        if (v != null) {
          const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) + 12 * 3600 * 1000;
          pts.push([t, +Number(v).toFixed(4)]);
        }
      } catch (e) {}
    }
    return pts;
  };
  const [btc, eth, usdtRaw, usdCbr] = await Promise.all([
    getSeries("bitcoin", "usd"),
    getSeries("ethereum", "usd"),
    getSeries("tether", "rub"),
    getCbrSeries(),
  ]);
  if (btc.length < 2 && eth.length < 2 && usdtRaw.length < 2 && usdCbr.length < 2) return null;
  const usdt = scale === 1 ? usdtRaw : usdtRaw.map((p) => [p[0], +(p[1] * scale).toFixed(2)]);
  const data = { updatedAt: new Date().toISOString(), btc, eth, usdt, usdtScale: scale, usdCbr };
  try {
    await env.DATA.put("coinCharts", JSON.stringify(data));
  } catch (e) {
    console.log("coinCharts:", e.message);
  }
  return data;
}

export async function getRates(env) {
  const raw = await env.DATA.get(KV_KEY);
  if (raw) {
    const cached = JSON.parse(raw);
    if (Date.now() - new Date(cached.updatedAt).getTime() < TTL_MS) return cached;
  }
  try {
    return await refreshRates(env);
  } catch (e) {
    if (raw) return JSON.parse(raw); // стейл-кэш лучше, чем ничего
    throw e;
  }
}

// Курс USDT→RUB для конвертации РФ-активов в USD (один источник с дашбордом)
export async function getUsdtRub(env) {
  try {
    const r = await getRates(env);
    if (r.usdtRub) return r.usdtRub;
  } catch (e) { /* ниже фолбэк */ }
  return 90; // деградация: приблизительный курс, если API недоступен
}
