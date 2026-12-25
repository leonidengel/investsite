// src/rf.js
// Синтетический кошелёк «Other assets»: только ручные активы (KV manual) в рублях.
// AKMMA и запросы к MOEX удалены (2026-12-25).

import { RF_WALLET } from "./config.js";
import { getUsdtRub } from "./rates.js";

// Всё в рублях; в доллары переводим по курсу USDT→₽ (один источник с верхним блоком).
export async function rfWalletSnapshot(env) {
  const rate = await getUsdtRub(env); // ₽ за 1 USDT (≈ USD), для USD-полей donut
  const positions = [];
  let totalRub = 0;
  // Ручные активы (KV manual): [{id, name, value}] — название + стоимость в ₽
  // (старый формат {units, priceRub} тоже поддерживаем)
  try {
    const raw = await env.DATA.get("manual");
    const manual = raw ? JSON.parse(raw) : [];
    for (const m of manual) {
      const valueRub = m.value != null ? Number(m.value) : (Number(m.units) || 0) * (Number(m.priceRub) || 0);
      if (!(valueRub > 0)) continue;
      const included = m.enabled !== false; // галочка в UI: неотмеченные не идут в итог
      if (included) totalRub += valueRub;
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
        ...(included ? {} : { excluded: true }),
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
