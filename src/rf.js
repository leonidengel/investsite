// src/rf.js
// РФ-инструменты (бэкенд-слой, UI пока не нужен) — только watchlist из config.js.
// Акции (TQBR), облигации (TQOB), паи фондов (INAV) по одному запросу на бумагу
// (MOEX ISS отдаёт ~1KB на инструмент) — на бесплатном тарифе Workers помещается
// с большим запасом, крон обновляет сам.

import { RF_WATCHLIST, RF_WALLET } from "./config.js";
import { getUsdtRub } from "./rates.js";

// MOEX с 2026 отдаёт сертификат «Russian Trusted Sub CA» — Cloudflare его не доверяет
// (ошибка 526), поэтому ходим по HTTP (порт 80): данные те же, публичные.
const ISS = "http://iss.moex.com/iss";
const KV_RF = "rf"; // { updatedAt, items: [...] }

const base = "iss.meta=off&iss.only=securities,marketdata";

// URL одного инструмента по классу
function secUrl(secid, klass) {
  const c = "&securities.columns=SECID,SHORTNAME,ISIN,SECTYPE,PREVPRICE,BOARDID" +
    "&marketdata.columns=SECID,LAST,LASTCHANGEPRCNT,WAPRICE,VALUE,ISSUECAPITALIZATION,TRADINGSTATUS,UPDATETIME,BOARDID";
  const b = "&securities.columns=SECID,SHORTNAME,ISIN,MATDATE,COUPONVALUE,COUPONPERCENT,ACCRUEDINT,YIELDATPREVWAPRICE,PREVPRICE,BOARDID" +
    "&marketdata.columns=SECID,LAST,LASTCHANGEPRCNT,WAPRICE,VALUE,TRADINGSTATUS,UPDATETIME,BOARDID";
  const p = "&securities.columns=SECID,SHORTNAME,BOARDID" +
    "&marketdata.columns=SECID,LASTVALUE,CURRENTVALUE,LASTCHANGEPRC,MONTHCHANGEPRC,YEARCHANGEPRC,CAPITALIZATION,UPDATETIME,TRADEDATE,BOARDID";
  const path =
    klass === "stocks" ? `engines/stock/markets/shares/securities/${secid}` :
    klass === "bonds" ? `engines/stock/markets/bonds/securities/${secid}` :
    `engines/stock/markets/index/boards/INAV/securities/${secid}`;
  const cols = klass === "stocks" ? c : klass === "bonds" ? b : p;
  return `${ISS}/${path}.json?${base}${cols}`;
}

// Бумага может торговаться на нескольких досках — берём основную.
const MAIN_BOARD = { stocks: "TQBR", bonds: "TQOB", pifs: "INAV" };

function zip(columns, rows) {
  return (rows || []).map((r) => {
    const o = {};
    columns.forEach((c, i) => {
      if (i < r.length) o[c] = r[i];
    });
    return o;
  });
}

function rowForBoard(sec, md, board) {
  if (!sec.length) return null;
  let i = sec.findIndex((s, idx) => s.BOARDID === board && md[idx]);
  if (i === -1) i = 0;
  return [sec[i], md[i] || {}];
}

function changePct(apiVal, last, prev) {
  if (apiVal) return apiVal;
  if (last != null && prev) return +(((last - prev) / prev) * 100).toFixed(2);
  return apiVal ?? null;
}

async function fetchSecurity(item) {
  const res = await fetch(secUrl(item.secid, item.klass));
  if (!res.ok) throw new Error(`MOEX ${item.secid} ${res.status}`);
  const j = await res.json();
  const sec = zip(j.securities?.columns, j.securities?.data);
  const md = zip(j.marketdata?.columns, j.marketdata?.data);
  const [s, m] = rowForBoard(sec, md, MAIN_BOARD[item.klass]) || [null, null];
  if (!s) return { secid: item.secid, name: item.name, klass: item.klass, error: "not found" };

  const common = {
    secid: item.secid,
    name: item.name,
    klass: item.klass,
    isin: s.ISIN ?? null,
    last: m.LAST ?? m.LASTVALUE ?? m.CURRENTVALUE ?? null,
    trading: m.TRADINGSTATUS ?? null,
    updated: m.UPDATETIME ?? null,
  };
  if (item.klass === "stocks") {
    return {
      ...common,
      sectype: s.SECTYPE ?? null,
      prev: s.PREVPRICE ?? null,
      changePct: changePct(m.LASTCHANGEPRCNT, common.last, s.PREVPRICE),
      wap: m.WAPRICE ?? null,
      value: m.VALUE ?? null,
      cap: m.ISSUECAPITALIZATION ?? null,
    };
  }
  if (item.klass === "bonds") {
    return {
      ...common,
      prev: s.PREVPRICE ?? null,
      changePct: changePct(m.LASTCHANGEPRCNT, common.last, s.PREVPRICE),
      matDate: s.MATDATE ?? null,
      coupon: s.COUPONVALUE ?? null,
      couponPct: s.COUPONPERCENT ?? null,
      accInt: s.ACCRUEDINT ?? null,
      yield: s.YIELDATPREVWAPRICE ?? null, // доходность к погашению
      wap: m.WAPRICE ?? null,
      value: m.VALUE ?? null,
    };
  }
  // pifs (INAV)
  return {
    ...common,
    lastValue: m.LASTVALUE ?? null,
    currentValue: m.CURRENTVALUE ?? null,
    changePct: m.LASTCHANGEPRC ?? null,
    monthPct: m.MONTHCHANGEPRC ?? null,
    yearPct: m.YEARCHANGEPRC ?? null,
    cap: m.CAPITALIZATION ?? null,
    tradeDate: m.TRADEDATE ?? null,
  };
}

export async function refreshRF(env) {
  const results = await Promise.all(
    RF_WATCHLIST.map((item) =>
      fetchSecurity(item)
        .catch((e) => ({ secid: item.secid, name: item.name, klass: item.klass, error: String(e.message || e) }))
    )
  );
  const snap = { updatedAt: new Date().toISOString(), items: results };
  await env.DATA.put(KV_RF, JSON.stringify(snap));
  return snap;
}

export async function getRF(env) {
  const raw = await env.DATA.get(KV_RF);
  if (raw) return JSON.parse(raw);
  return refreshRF(env);
}

// ---------- Синтетический кошелёк «Other assets» ----------
// Всё в рублях: цены MOEX INAV × количество паёв. В доллары НЕ переводим —
// карточка показывает ₽. Для общего donut (в USD) клиент конвертирует через
// поле valueUsd (курс USDT→₽ берём из rates.js — один источник с верхним блоком).
export async function rfWalletSnapshot(env) {
  const rate = await getUsdtRub(env); // ₽ за 1 USDT (≈ USD), для USD-полей donut
  const secs = await Promise.all(
    RF_WALLET.holdings.map((h) => fetchSecurity(h).catch((e) => ({ secid: h.secid, error: String(e.message || e) })))
  );
  const positions = [];
  let totalRub = 0;
  RF_WALLET.holdings.forEach((h, i) => {
    const s = secs[i];
    const price = s.lastValue ?? s.last; // цена пая/бумаги в рублях
    if (price == null || s.error) throw new Error(`MOEX ${h.secid}: ${s.error || "no price"}`);
    const valueRub = price * h.units;
    totalRub += valueRub;
    positions.push({
      value: valueRub, // ₽ — так показывает карточка
      valueUsd: valueRub / rate, // для donut и «All wallets»
      symbol: h.secid,
      name: h.name,
      icon: "",
      chain: "moex",
      type: "wallet",
      cat: "stable", // денежный рынок ≈ стейбл
      protocol: "MOEX",
      amount: h.units,
      pool: null,
    });
  });
  // Ручные активы (KV manual): [{id, name, value}] — название + стоимость в ₽
  // (старый формат {units, priceRub} тоже поддерживаем)
  try {
    const raw = await env.DATA.get("manual");
    const manual = raw ? JSON.parse(raw) : [];
    for (const m of manual) {
      const valueRub = m.value != null ? Number(m.value) : (Number(m.units) || 0) * (Number(m.priceRub) || 0);
      if (!(valueRub > 0)) continue;
      totalRub += valueRub;
      const nm = String(m.name || m.symbol || "?");
      positions.push({
        value: valueRub,
        valueUsd: valueRub / rate,
        symbol: nm,
        name: nm,
        icon: "",
        chain: "",
        type: "wallet",
        cat: "crypto", // ручные активы — не стейблы (может быть золото/вклад)
        protocol: "Manual",
        amount: null,
        manualId: m.id,
        pool: null,
      });
    }
  } catch (e) {
    console.log("manual:", e.message);
  }
  const totalUsd = totalRub / rate;
  return {
    id: RF_WALLET.id,
    name: RF_WALLET.name,
    address: RF_WALLET.address,
    sources: RF_WALLET.sources,
    ok: true,
    error: null,
    posError: null,
    currency: "RUB", // клиент показывает ₽ и форматирует по-русски
    portfolio: { total: totalRub, totalUsd, chains: {}, types: {}, changes: {} },
    positions,
    categories: { stable: totalRub, crypto: 0, defi: 0, borrowed: 0 }, // в ₽
    categoriesUsd: { stable: totalUsd, crypto: 0, defi: 0, borrowed: 0 }, // для donut
    health: null,
    checkedAt: new Date().toISOString(),
  };
}
