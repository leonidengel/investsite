#!/usr/bin/env node
// scripts/sync-portfolio.mjs
// Внешний синк портфеля: Zerion (2 крипто-кошелька) + РФ-кошелёк (MOEX) + ручные активы
// + точка истории + курсы. Пишет snapshot / history / rates / rf в Cloudflare KV.
//
// Почему не в Worker'е: бесплатный тариф Workers ходит с общих egress-IP Cloudflare,
// на которых Zerion режет по лимиту freeorgip («Too many free organizations» → 429),
// а CoinGecko — 429 Rate Limit. Поэтому запросы делает этот скрипт (Mac или GitHub Actions),
// а Worker только отдаёт готовое из KV (0 запросов наружу).
//
// Запуск локально:
//   ZERION_API_KEY=$(cat credentials/zerion-key.txt) \
//   CLOUDFLARE_API_TOKEN=$(cat credentials/cloudflare-token.txt) \
//   CLOUDFLARE_ACCOUNT_ID=7beedd406ca090ad9f054c96b6ac468b \
//   node scripts/sync-portfolio.mjs
//
// В CI: .github/workflows/sync-portfolio.yml (каждые 15 минут)

import { refreshAll, ensureRF } from "../src/index.js";
import { refreshRates } from "../src/rates.js";

const CF_API = "https://api.cloudflare.com/client/v4";
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID;
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const NS_ID = process.env.KV_NAMESPACE_ID || "4456a772c48d459c8470e322052c0c4c"; // binding DATA, см. wrangler.toml

if (!process.env.ZERION_API_KEY) {
  console.error("✘ ZERION_API_KEY не задан");
  process.exit(1);
}
if (!ACCOUNT || !TOKEN) {
  console.error("✘ нужны CLOUDFLARE_ACCOUNT_ID и CLOUDFLARE_API_TOKEN");
  process.exit(1);
}

// Минимальный адаптер KV через Cloudflare REST API (тот же биндинг DATA, что у воркера)
async function kvGet(key) {
  const u = `${CF_API}/accounts/${ACCOUNT}/storage/kv/namespaces/${NS_ID}/values/${encodeURIComponent(key)}`;
  const r = await fetch(u, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`KV get ${key}: ${r.status} ${await r.text()}`);
  return await r.text();
}
async function kvPut(key, value) {
  const u = `${CF_API}/accounts/${ACCOUNT}/storage/kv/namespaces/${NS_ID}/values/${encodeURIComponent(key)}`;
  const r = await fetch(u, {
    method: "PUT",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "text/plain" },
    body: value,
  });
  if (!r.ok) throw new Error(`KV put ${key}: ${r.status} ${await r.text()}`);
}

const env = {
  ZERION_API_KEY: process.env.ZERION_API_KEY,
  DATA: { get: kvGet, put: kvPut },
};

// 1) Курсы: CoinGecko с IP GitHub-раннера работает (с IP Cloudflare — 429)
await refreshRates(env).catch((e) => console.error("rates:", e.message));

// 2) Снапшот портфеля: Zerion + РФ-кошелёк (MOEX) + ручные активы + точка истории
const snap = await refreshAll(env);

// 3) РФ-watchlist для /api/rf (MOEX по HTTP; TTL в ensureRF — раз в час)
await ensureRF(env).catch((e) => console.error("rf:", e.message));

for (const w of snap.wallets) {
  console.log(`• ${w.id} ${w.name}: ok=${w.ok} err=${w.error || "-"} total=${w.portfolio?.total ?? "-"}`);
}
console.log("✔ snapshot updated:", snap.updatedAt);
