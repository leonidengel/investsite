import { WALLETS, STABLECOIN_SYMBOLS, RF_WALLET } from "./config.js";
import { rfWalletSnapshot } from "./rf.js";
import { getRates } from "./rates.js";
import { DASHBOARD_HTML, DASHBOARD_JS, DASHBOARD_JS2, DASHBOARD_JS3 } from "./dashboard.js";

const KV_KEY = "snapshot";
// Ключи KV для страницы «Горячие пулы» (готовые строки, рендерит скрипт sync-pools)
const KV_POOLS_HTML = "poolsHtml";
const KV_POOLS_JSON = "poolsJson";
const KV_RATES = "defiRates"; // APR/TVL по протоколам (строит sync-pools.mjs из дампа DefiLlama)
const KV_RATES_CACHE = "rates"; // курсы + F&G + mcap (пишет sync-portfolio.mjs)
const KV_HISTORY = "history"; // сырой временной ряд {t,total,mcap}[] (15 мин, ~41 день)
const KV_HISTORY_DAILY = "historyDaily"; // дневная история (1 точка/день) — для годового графика
const KV_MANUAL = "manual";    // ручные активы (Other assets): [{id, name, value, enabled}] — стоимость в ₽
const KV_COIN_CHARTS = "coinCharts"; // недельные графики BTC/ETH [[t,price],...] (пишет sync-portfolio)
const HISTORY_CAP = 4000;      // ~41 день по 96 точек/сутки — хватает на 30 дней
const HISTORY_DAILY_CAP = 400; // ~1 год + запас дневных точек

// ---------- Zerion API ----------
function zerionAuth(apiKey) {
  return "Basic " + btoa(apiKey + ":");
}

// Ретраи на 429 (рейт-лимит Zerion) с нарастающей паузой
async function fetchWithRetry(url, init, tries = 3) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, init);
    if (res.status !== 429) return res;
    await new Promise((r) => setTimeout(r, 700 * (i + 1)));
  }
  return fetch(url, init);
}

async function zerionPortfolio(address, apiKey) {
  const url = `https://api.zerion.io/v1/wallets/${address}/portfolio?currency=usd&filter%5Bpositions%5D=no_filter`;
  const res = await fetchWithRetry(url, { headers: { Authorization: zerionAuth(apiKey) } });
  if (!res.ok) throw new Error(`Zerion portfolio ${res.status}`);
  const j = await res.json();
  const a = j.data?.attributes || {};
  return {
    total: a.total?.positions ?? 0,
    chains: a.positions_distribution_by_chain || {},
    types: a.positions_distribution_by_type || {},
    changes: a.changes || {},
  };
}

async function zerionPositions(address, apiKey) {
  const url = `https://api.zerion.io/v1/wallets/${address}/positions/?currency=usd&filter%5Bpositions%5D=no_filter`;
  const res = await fetchWithRetry(url, { headers: { Authorization: zerionAuth(apiKey) } });
  if (!res.ok) throw new Error(`Zerion positions ${res.status}`);
  const j = await res.json();
  return (j.data || [])
    .filter((p) => p.attributes?.flags?.displayable !== false) // отсекаем aToken-расписки и долговые токены
    .map((p) => {
      const a = p.attributes || {};
      const fi = a.fungible_info || {};
      const chain = p.relationships?.chain?.data?.id || a.chain?.id || "?";
      const type = a.position_type || a.type || "wallet";
      // Категория для donut: в DeFi / долг / стейблкоин / крипта
      const symbol = (fi.symbol || "?").toUpperCase();
      let cat;
      if (type === "loan" || type === "borrowed") cat = "borrowed";
      else if (type !== "wallet") cat = "defi";
      else cat = STABLECOIN_SYMBOLS.has(symbol) ? "stable" : "crypto";
      // LP-позиция: Zerion именует её «Uniswap V3 WETH/USDC Pool (#5680233)» —
      // по этому имени группируем две половины пары в одну позицию
      const posName = String(a.name || "");
      const isPoolPos = /Pool \(#\d+\)$/.test(posName);
      return {
        value: Number(a.value) || 0,
        symbol: fi.symbol || "?",
        name: isPoolPos ? posName : fi.name || fi.symbol || "?",
        icon: fi.icon?.url || "",
        chain,
        type,
        cat,
        protocol: a.protocol || "",
        pool: isPoolPos ? posName : null, // ключ группы LP-пары
        amount: a.quantity?.float ?? null, // количество токена в позиции
      };
    })
    .filter((p) => p.value > 0)
    .sort((x, y) => y.value - x.value);
}

// ---------- Aave V3 Health Factor (on-chain, как в DeBank) ----------
const AAVE_V3 = {
  arbitrum: { pool: "0x794a61358D6845594F94dc1DB02A252b5b4814aD", rpc: "https://arb1.arbitrum.io/rpc" },
  base: { pool: "0xA238Dd80C259a72e81d7e4664a9801593F98d1c5", rpc: "https://mainnet.base.org" },
  ethereum: { pool: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2", rpc: "https://eth.llamarpc.com" },
};

async function aaveHealth(walletAddress, positions) {
  const aave = positions.find((p) => p.protocol === "Aave V3");
  if (!aave) return null;
  const cfg = AAVE_V3[aave.chain];
  if (!cfg) return null;
  const addr = walletAddress.slice(2).toLowerCase();
  const data = "0xbf92857c" + "0".repeat(24) + addr; // getUserAccountData(address)
  try {
    const res = await fetch(cfg.rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: cfg.pool, data }, "latest"] }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    const hex = j.result;
    if (!hex || hex.length < 2 + 6 * 64) return null;
    const read = (i) => BigInt("0x" + hex.slice(2 + i * 64, 2 + (i + 1) * 64));
    const collateral = Number(read(0)) / 1e8;
    const debt = Number(read(1)) / 1e8;
    const hf = Number(read(5)) / 1e18;
    return { collateral, debt, hf, hasDebt: debt > 1 };
  } catch (e) {
    return null;
  }
}

// ---------- Обновление и кэш (портфель) ----------
// Экспортируется для внешнего синка (scripts/sync-portfolio.mjs): с IP Cloudflare
// Zerion отвечает 429 («Too many free organizations»), поэтому синк идёт из CI/с Mac.
export async function refreshAll(env) {
  const apiKey = env.ZERION_API_KEY;
  if (!apiKey) {
    const empty = { updatedAt: new Date().toISOString(), error: "ZERION_API_KEY не задан", wallets: [] };
    await env.DATA.put(KV_KEY, JSON.stringify(empty));
    return empty;
  }
  const wallets = [];
  for (const w of WALLETS) {
    const [pf, pos] = await Promise.allSettled([
      zerionPortfolio(w.address, apiKey),
      zerionPositions(w.address, apiKey),
    ]);
    // Категории активов для donut: стейблы / крипта / в DeFi / долг
    const categories = { stable: 0, crypto: 0, defi: 0, borrowed: 0 };
    if (pos.status === "fulfilled") {
      for (const p of pos.value) categories[p.cat] = (categories[p.cat] || 0) + p.value;
    }
    // Health Factor Aave V3 (on-chain) — только если есть Aave-позиции
    const health = pos.status === "fulfilled" ? await aaveHealth(w.address, pos.value) : null;
    wallets.push({
      id: w.id,
      name: w.name,
      address: w.address,
      sources: w.sources,
      ok: pf.status === "fulfilled",
      error: pf.status === "rejected" ? String(pf.reason?.message || pf.reason) : null,
      portfolio: pf.status === "fulfilled" ? pf.value : null,
      positions: pos.status === "fulfilled" ? pos.value : [],
      categories,
      health,
      posError: pos.status === "rejected" ? String(pos.reason?.message || pos.reason) : null,
      checkedAt: new Date().toISOString(),
    });
    await new Promise((r) => setTimeout(r, 250)); // разносим запросы, чтобы не ловить 429
  }
  // Синтетический кошелёк «Other assets» (ручные активы, ₽), env для курса USDT→₽
  try {
    wallets.push(await rfWalletSnapshot(env));
  } catch (e) {
    wallets.push({
      id: "wallet-c", name: "Other assets", address: "Manual", sources: [],
      ok: false, error: String(e.message || e), portfolio: null, positions: [],
      categories: { stable: 0, crypto: 0, defi: 0, borrowed: 0 }, health: null,
      posError: null, checkedAt: new Date().toISOString(),
    });
  }
  const snapshot = { updatedAt: new Date().toISOString(), wallets };
  await env.DATA.put(KV_KEY, JSON.stringify(snapshot));
  await saveHistoryPoint(env, wallets); // история стоимости — для графика (лёгкая KV-запись)
  return snapshot;
}

// Точка истории: суммарная стоимость портфеля (в USD, нетто). Каждые 15 мин
// крон добавляет одну точку {t, total} в KV history — для графика в верхнем блоке.
async function saveHistoryPoint(env, wallets) {
  try {
    // Пишем точку только когда ВСЕ кошельки получены успешно: частичный сбой
    // (один кошелёк ERR/пустой) давал бы ложный провал на графике.
    if (!wallets.length || wallets.some((w) => !w.ok || !w.portfolio)) return;
    let total = 0;
    for (const w of wallets) total += w.portfolio.totalUsd || w.portfolio.total || 0;
    if (!(total > 0)) return; // нулевые точки не пишем
    // mcap (общая капитализация крипторынка) — берём из свежего кэша rates,
    // чтобы не дёргать CoinGecko лишним запросом
    let mcap = null;
    try {
      const rr = await env.DATA.get(KV_RATES_CACHE);
      if (rr) {
        const rj = JSON.parse(rr);
        // В историю пишем mcap только от основного источника (CoinGecko): fallback
        // CoinLore даёт систематически другое значение (~3.5% ниже) и ломает график.
        if (rj.mcapSource === "coingecko") mcap = rj.totalMcap ?? null;
      }
    } catch (e) {}
    const raw = await env.DATA.get(KV_HISTORY);
    let hist = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(hist)) hist = [];
    // Подчищаем старые битые точки, если они были
    hist = hist.filter((p) => p && Number.isFinite(p.total) && p.total > 0);
    const prev = hist.length ? hist[hist.length - 1] : null;
    const now = Date.now();
    // Защита от выбросов: скачок >35% меньше чем за 2ч — почти наверняка
    // сбой одного источника (а не реальное движение), точку пропускаем.
    if (prev && now - prev.t < 2 * 60 * 60 * 1000 && Math.abs(total - prev.total) / prev.total > 0.35) return;
    const point = { t: now, total: Math.round(total * 100) / 100, mcap };
    hist.push(point);
    if (hist.length > HISTORY_CAP) hist = hist.slice(-HISTORY_CAP);
    await env.DATA.put(KV_HISTORY, JSON.stringify(hist));
    // Дневная история для годового графика: одна точка на UTC-день (обновляем
    // сегодняшнюю по мере синков, новые дни добавляем), cap ~400 дней.
    try {
      const rawD = await env.DATA.get(KV_HISTORY_DAILY);
      let daily = rawD ? JSON.parse(rawD) : [];
      if (!Array.isArray(daily)) daily = [];
      daily = daily.filter((p) => p && Number.isFinite(p.total) && p.total > 0);
      const day = new Date(now).toISOString().slice(0, 10);
      const lastD = daily.length ? daily[daily.length - 1] : null;
      if (lastD && new Date(lastD.t).toISOString().slice(0, 10) === day) {
        daily[daily.length - 1] = point;
      } else {
        daily.push(point);
      }
      if (daily.length > HISTORY_DAILY_CAP) daily = daily.slice(-HISTORY_DAILY_CAP);
      await env.DATA.put(KV_HISTORY_DAILY, JSON.stringify(daily));
    } catch (e) {
      console.log("historyDaily:", e.message);
    }
  } catch (e) {
    console.log("history:", e.message);
  }
}

async function getSnapshot(env) {
  const raw = await env.DATA.get(KV_KEY);
  if (raw) return JSON.parse(raw);
  // Снапшот строит внешний синк (GH Actions). Воркер сам к Zerion не ходит:
  // с общего egress-IP Cloudflare он получает 429 и испортил бы снапшот ошибками.
  return { updatedAt: new Date().toISOString(), wallets: [], error: "snapshot not synced yet" };
}

// Пересобирает кошелёк «Other assets» в снапшоте из KV manual сразу после add/del
// (не дожидаясь GH-синка).
async function updateSnapshotRF(env) {
  try {
    const raw = await env.DATA.get(KV_KEY);
    if (!raw) return;
    const snap = JSON.parse(raw);
    const w = (snap.wallets || []).find((x) => x.id === "wallet-c");
    if (!w) return;
    let rate = w.portfolio && w.portfolio.total && w.portfolio.totalUsd
      ? w.portfolio.total / w.portfolio.totalUsd : 0;
    if (!(rate > 0)) {
      try {
        const rr = await env.DATA.get(KV_RATES_CACHE);
        if (rr) rate = JSON.parse(rr).usdtRub || 0;
      } catch (e) {}
    }
    if (!(rate > 0)) rate = 90;
    const rawM = await env.DATA.get(KV_MANUAL);
    const manual = rawM ? JSON.parse(rawM) : [];
    const positions = [];
    let totalRub = 0;
    for (const m of manual) {
      const valueRub = m.value != null ? Number(m.value) : (Number(m.units) || 0) * (Number(m.priceRub) || 0);
      if (!(valueRub > 0)) continue;
      const included = m.enabled !== false; // галочка в UI: неотмеченные не идут в итог
      if (included) totalRub += valueRub;
      const nm = String(m.name || m.symbol || "?");
      positions.push({
        value: valueRub, valueUsd: valueRub / rate, symbol: nm, name: nm, icon: "",
        chain: "", type: "wallet", cat: "crypto", protocol: "Manual", amount: null,
        manualId: m.id, pool: null, ...(included ? {} : { excluded: true }),
      });
    }
    const totalUsd = totalRub / rate;
    w.name = RF_WALLET.name;
    w.address = RF_WALLET.address;
    w.sources = RF_WALLET.sources;
    w.positions = positions;
    w.portfolio = { ...(w.portfolio || {}), total: totalRub, totalUsd };
    w.categories = { stable: totalRub, crypto: 0, defi: 0, borrowed: 0 };
    w.categoriesUsd = { stable: totalUsd, crypto: 0, defi: 0, borrowed: 0 };
    w.ok = true;
    w.error = null;
    w.checkedAt = new Date().toISOString();
    await env.DATA.put(KV_KEY, JSON.stringify(snap));
  } catch (e) {
    console.log("updateSnapshotRF:", e.message);
  }
}

// ---------- Триггер GitHub Actions (workflow_dispatch) ----------
// GitHub schedule на free-тарифе сильно задерживается (часы вместо минут),
// поэтому синк дёргает крон воркера (*/15 — у Cloudflare он точный).
// Нужен Worker-secret GITHUB_DISPATCH_TOKEN (PAT с правом Actions: write).
function dispatchWorkflow(env, file) {
  if (!env.GITHUB_DISPATCH_TOKEN) return Promise.resolve(false);
  return fetch(
    `https://api.github.com/repos/leonidengel/investsite/actions/workflows/${file}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.GITHUB_DISPATCH_TOKEN,
        Accept: "application/vnd.github+json",
        "User-Agent": "investsite-worker",
      },
      body: JSON.stringify({ ref: "main" }),
    }
  ).then((r) => {
    if (!r.ok) console.log("dispatch", file, r.status);
    return r.ok;
  }).catch(() => false);
}

// Пулы: дёргаем GH-синк, если кэш старше ~55 мин (schedule у GitHub ненадёжен).
// Попытки диспатча ограничены разом в ~50 мин, чтобы упавший синк не спамил DefiLlama.
const POOLS_TTL = 55 * 60 * 1000;
const POOLS_RETRY = 50 * 60 * 1000;
async function ensurePools(env) {
  try {
    const raw = await env.DATA.get("poolsIndex");
    if (raw) {
      const age = Date.now() - new Date(JSON.parse(raw).updatedAt).getTime();
      if (age < POOLS_TTL) return;
    }
  } catch (e) { /* нет/битый индекс — пробуем обновить */ }
  try {
    const last = await env.DATA.get("poolsDispatchAt");
    if (last && Date.now() - new Date(last).getTime() < POOLS_RETRY) return;
    await env.DATA.put("poolsDispatchAt", new Date().toISOString());
  } catch (e) {}
  await dispatchWorkflow(env, "sync-pools.yml");
}

// ---------- Страница «Горячие пулы» ----------
// Саму страницу рендерит скрипт scripts/sync-pools.mjs (тяжёлый парсинг дампа
// DefiLlama не помещается в 10мс CPU бесплатного тарифа) и кладёт готовый HTML
// в KV (poolsHtml). Здесь только заглушка, пока данные не синхронизированы.
function poolsFallback() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Crect%20x%3D%2223%22%20y%3D%225%22%20width%3D%2218%22%20height%3D%229%22%20rx%3D%223%22%20fill%3D%22%23d97706%22%2F%3E%3Cpath%20d%3D%22M23%209h18%22%20stroke%3D%22%2392400e%22%20stroke-width%3D%222.5%22%2F%3E%3Cpath%20d%3D%22M19%2014h26c3.5%207%206%2013.5%206%2019.5C51%2044%2043%2052%2032%2052S13%2044%2013%2033.5c0-6%202.5-12.5%206-19.5z%22%20fill%3D%22%23f59e0b%22%2F%3E%3Cpath%20d%3D%22M13%2033.5C13%2044%2021%2052%2032%2052c6%200%2011-2%2015-5-3-5-9-8-16-8-4%200-8%201-12%203.5z%22%20fill%3D%22%23d97706%22%2F%3E%3Ctext%20x%3D%2232%22%20y%3D%2242%22%20font-family%3D%22Arial%2CHelvetica%2Csans-serif%22%20font-size%3D%2221%22%20font-weight%3D%22700%22%20fill%3D%22%237c2d12%22%20text-anchor%3D%22middle%22%3E%24%3C%2Ftext%3E%3C%2Fsvg%3E">
<title>Invest Portfolio — Hot Pools</title>
<style>
  body { font-family: ui-sans-serif, system-ui, sans-serif; background:#f4f6fa; color:#1b2433;
         margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:20px; }
  .box { background:#fff; border:1px solid #e4e8f0; border-radius:14px; padding:32px; max-width:460px; text-align:center; }
  h1 { font-size:20px; margin:0 0 8px; }
  p { color:#66718a; font-size:14px; line-height:1.5; margin:0 0 18px; }
  code { background:#eef2ff; color:#3b6ef5; padding:2px 8px; border-radius:6px; font-size:12px; }
  a { color:#3b6ef5; }
</style></head><body>
<div class="box">
  <h1>🔥 Hot Pools</h1>
  <p>Data not synced yet. Run <code>node scripts/sync-pools.mjs</code>
     (or wait for GitHub Actions) and the page will fill in.</p>
  <p><a href="/">← Back to dashboard</a></p>
</div>
</body></html>`;
}

// ---------- Обработчики ----------
export default {
  async scheduled(_event, env, ctx) {
    // Портфель и курсы считает внешний синк (scripts/sync-portfolio.mjs, GitHub Actions) —
    // с IP Cloudflare Zerion отвечает 429. Крон воркера (каждые 15 мин) только дёргает
    // его workflow_dispatch'ем (GitHub schedule задерживается) и пулы, если кэш устарел.
    const bg = ctx && ctx.waitUntil ? ctx.waitUntil.bind(ctx) : (p) => p;
    bg(dispatchWorkflow(env, "sync-portfolio.yml"));
    bg(ensurePools(env));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const json = (o, init) => Response.json(o, init);
    try {
      if (url.pathname === "/api/refresh") {
        // Портфель синкает CI, воркер наружу к Zerion не ходит.
        // Если задан GH-токен — просим GitHub Actions синкнуть прямо сейчас (опционально),
        // иначе просто отдаём текущий снапшот (свежесть — до 15 мин, крон синка).
        ctx.waitUntil(dispatchWorkflow(env, "sync-portfolio.yml"));
        return json(await getSnapshot(env));
      }
      if (url.pathname === "/api/data") {
        return json(await getSnapshot(env));
      }
      if (url.pathname === "/api/pools") {
        // Категории отдаём по одной (все 150 пулов ~29KB не проходят лимит ответа)
        const cat = url.searchParams.get("cat");
        if (cat) {
          const raw = await env.DATA.get(KV_POOLS_JSON + ":" + cat);
          if (!raw) return json({ error: "нет категории " + cat, updatedAt: null });
          return new Response(raw, { headers: { "content-type": "application/json; charset=utf-8" } });
        }
        const idx = await env.DATA.get("poolsIndex");
        if (!idx) return json({ error: "ещё не синхронизировано (запусти scripts/sync-pools.mjs)", updatedAt: null });
        return new Response(idx, { headers: { "content-type": "application/json; charset=utf-8" } });
      }
      if (url.pathname === "/api/defirates") {
        // Клиент запрашивает ТОЛЬКО нужные ключи: /api/defirates?q=Сеть~проект~символ,...
        // Извлекаем их regex'ом из чанка (KV-чтение 126KB — I/O, без парсинга всего).
        const q = url.searchParams.get("q") || "";
        if (!q) return json({});
        const want = {};
        for (const item of q.split(",")) {
          const parts = item.split("~");
          if (parts.length < 3) continue;
          const chain = decodeURIComponent(parts[0]);
          const key = decodeURIComponent(parts[1]) + "|" + decodeURIComponent(parts[2]);
          (want[chain] = want[chain] || []).push(key);
        }
        const out = {};
        for (const chain of Object.keys(want)) {
          const raw = await env.DATA.get(KV_RATES + ":" + chain);
          if (!raw) continue;
          const all = {};
          const re = /"([^"]+)":(\{[^}]+\})/g;
          let mm;
          while ((mm = re.exec(raw))) {
            try { all[mm[1]] = JSON.parse(mm[2]); } catch (e) { /* пропускаем */ }
          }
          for (const k of want[chain]) {
            if (all[k]) out[chain + "~" + k.replace("|", "~")] = all[k];
          }
        }
        return json(out);
      }
      if (url.pathname === "/api/rates") {
        try {
          return json(await getRates(env));
        } catch (e) {
          return json({ error: String(e.message || e), btcUsd: null, ethUsd: null, usdtRub: null, fng: null, fngLabel: null });
        }
      }
      if (url.pathname === "/api/charts") {
        // недельные графики BTC/ETH (кэш KV coinCharts, пишет GH-синк)
        const raw = await env.DATA.get(KV_COIN_CHARTS);
        return new Response(raw || "{}", { headers: { "content-type": "application/json; charset=utf-8" } });
      }
      if (url.pathname === "/api/manual") {
        if (request.method === "GET") {
          const raw = await env.DATA.get(KV_MANUAL);
          return json(raw ? JSON.parse(raw) : []);
        }
        if (request.method === "POST") {
          const body = await request.json().catch(() => null);
          // Основной формат: {name, value} (стоимость в ₽); старый {symbol,name,units,priceRub} тоже принимаем
          let value = body ? Number(body.value) : NaN;
          if (!(value > 0) && body && body.units != null && body.priceRub != null) {
            value = Number(body.units) * Number(body.priceRub);
          }
          const name = String((body && (body.name || body.symbol)) || "").trim();
          if (!name || !(value > 0)) {
            return json({ error: "нужны name и value (> 0)" }, { status: 400 });
          }
          const raw = await env.DATA.get(KV_MANUAL);
          const list = raw ? JSON.parse(raw) : [];
          const item = {
            id: Math.random().toString(36).slice(2, 10),
            name,
            value: Math.round(value * 100) / 100,
            enabled: true, // галочка «учитывать в итоге» (по умолчанию включена)
          };
          list.push(item);
          await env.DATA.put(KV_MANUAL, JSON.stringify(list));
          await updateSnapshotRF(env); // сразу показать актив в снапшоте (не ждать GH-синк)
          return json({ ok: true, item });
        }
        if (request.method === "PATCH") {
          // Переключить галочку «учитывать в итоге портфеля»
          const body = await request.json().catch(() => null);
          const id = body && body.id;
          if (!id) return json({ error: "нужен id" }, { status: 400 });
          const raw = await env.DATA.get(KV_MANUAL);
          const list = raw ? JSON.parse(raw) : [];
          const it = list.find((x) => x.id === id);
          if (!it) return json({ error: "not found" }, { status: 404 });
          it.enabled = body.enabled === undefined ? !(it.enabled !== false) : !!body.enabled;
          await env.DATA.put(KV_MANUAL, JSON.stringify(list));
          await updateSnapshotRF(env);
          return json({ ok: true, item: it });
        }
        if (request.method === "DELETE") {
          const id = url.searchParams.get("id");
          if (!id) return json({ error: "нет id" }, { status: 400 });
          const raw = await env.DATA.get(KV_MANUAL);
          const list = raw ? JSON.parse(raw) : [];
          await env.DATA.put(KV_MANUAL, JSON.stringify(list.filter((x) => x.id !== id)));
          await updateSnapshotRF(env);
          return json({ ok: true });
        }
        return json({ error: "method" }, { status: 405 });
      }
      if (url.pathname === "/api/history") {
        const days = Number(url.searchParams.get("days") || 7);
        // Длинные окна (>45 дней) отдаём из дневной истории (лёгкий KV и JSON);
        // короткие — из сырой 15-минутной.
        const raw = await env.DATA.get(days > 45 ? KV_HISTORY_DAILY : KV_HISTORY);
        if (!raw) return json([]);
        const histAll = JSON.parse(raw);
        // Страховка от старых битых точек: нулевые/невалидные total не отдаём
        const hist = (Array.isArray(histAll) ? histAll : []).filter((p) => p && Number.isFinite(p.total) && p.total > 0);
        // Окно по времени (а не по числу точек): после чистки/пропусков точек
        // «30 дней» действительно означают последние 30 дней.
        const since = Date.now() - days * 86400000;
        let out = hist.filter((p) => p.t >= since);
        // Прореживаем большие окна (<= 200 точек): лёгкий ответ и быстрый SVG.
        // Крайние точки сохраняем, чтобы период/изменение не искажались.
        const MAX_POINTS = 200;
        if (out.length > MAX_POINTS) {
          const step = Math.ceil(out.length / MAX_POINTS);
          const thin = [];
          for (let i = 0; i < out.length; i += step) thin.push(out[i]);
          if (thin[thin.length - 1] !== out[out.length - 1]) thin.push(out[out.length - 1]);
          out = thin;
        }
        return json(out);
      }
      if (url.pathname === "/pools") {
        const raw = await env.DATA.get(KV_POOLS_HTML);
        if (!raw) return new Response(poolsFallback(), {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
        return new Response(raw, { headers: { "content-type": "text/html; charset=utf-8" } });
      }
      if (url.pathname === "/dash.js") {
        // Клиентский JS дашборда отдельным файлом (оболочка+JS вместе больше лимита ответа)
        return new Response(DASHBOARD_JS, {
          headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-cache" },
        });
      }
      if (url.pathname === "/dash2.js") {
        // Доп. клиентский код (график истории + ручные активы) — чтобы /dash.js
        // не превысил лимит ответа бесплатного тарифа (~19.5KB)
        return new Response(DASHBOARD_JS2, {
          headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-cache" },
        });
      }
      if (url.pathname === "/dash3.js") {
        // Full Portfolio в 3-й колонке верхнего блока
        return new Response(DASHBOARD_JS3, {
          headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-cache" },
        });
      }
      // Дашборд: статичная оболочка, данные тянет сам браузер через /api/data
      return new Response(DASHBOARD_HTML, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    } catch (e) {
      return new Response("Error: " + e.message, { status: 500 });
    }
  },
};
