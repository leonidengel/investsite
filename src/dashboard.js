// src/dashboard.js
// Статичная HTML-оболочка дашборда (DASHBOARD_HTML) + клиентский JS (DASHBOARD_JS).
// Worker отдаёт их как есть (0 работы при запросе), браузер сам тянет /api/data
// и рисует всё. Клиентский JS вынесен в отдельный ответ /dash.js: суммарно HTML+JS
// больше лимита ответа бесплатного тарифа (~19.5KB), по отдельности — меньше.

export const DASHBOARD_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Crect%20x%3D%2223%22%20y%3D%225%22%20width%3D%2218%22%20height%3D%229%22%20rx%3D%223%22%20fill%3D%22%23d97706%22%2F%3E%3Cpath%20d%3D%22M23%209h18%22%20stroke%3D%22%2392400e%22%20stroke-width%3D%222.5%22%2F%3E%3Cpath%20d%3D%22M19%2014h26c3.5%207%206%2013.5%206%2019.5C51%2044%2043%2052%2032%2052S13%2044%2013%2033.5c0-6%202.5-12.5%206-19.5z%22%20fill%3D%22%23f59e0b%22%2F%3E%3Cpath%20d%3D%22M13%2033.5C13%2044%2021%2052%2032%2052c6%200%2011-2%2015-5-3-5-9-8-16-8-4%200-8%201-12%203.5z%22%20fill%3D%22%23d97706%22%2F%3E%3Ctext%20x%3D%2232%22%20y%3D%2242%22%20font-family%3D%22Arial%2CHelvetica%2Csans-serif%22%20font-size%3D%2221%22%20font-weight%3D%22700%22%20fill%3D%22%237c2d12%22%20text-anchor%3D%22middle%22%3E%24%3C%2Ftext%3E%3C%2Fsvg%3E">
<title>Invest Portfolio — Dashboard</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
         background:#f4f6fa; color:#1b2433; margin:0; padding:20px; overflow-x:hidden;
         -webkit-tap-highlight-color:transparent; }
  svg { max-width:100%; height:auto; }
  .wrap { max-width:1280px; margin:0 auto; }
  h1 { font-size:22px; margin:0 0 4px; }
  .sub { color:#66718a; font-size:13px; margin-bottom:20px; display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .cards { display:grid; grid-template-columns:repeat(3, 1fr); gap:16px; }
  @media (max-width:640px) {
    body { padding:12px; padding-top:max(12px, env(safe-area-inset-top)); padding-bottom:calc(12px + env(safe-area-inset-bottom)); }
    .cards { grid-template-columns:1fr; }
    .card.comb { grid-column:1; }
    h1 { font-size:19px; }
    .src, .refresh { padding:10px 14px; }
  }
  .spinner { width:30px; height:30px; border:3px solid #dbe3f7; border-top-color:#3b6ef5; border-radius:50%;
             animation:spin .8s linear infinite; margin:40px auto; }
  @keyframes spin { to { transform:rotate(360deg); } }
  .loading-txt { color:#8b93a7; font-size:13px; text-align:center; margin-top:-20px; padding-bottom:40px; }
  .manual-form { margin-top:8px; display:grid; gap:6px; }
  .manual-form.hidden { display:none; }
  .mf { border:1px solid #e4e8f0; border-radius:8px; padding:6px 10px; font-size:12px; font-family:inherit; }
  .stats { display:flex; gap:14px; flex-wrap:wrap; margin:0 0 12px; font-size:12px; color:#66718a; }
  .stat b { color:#1b2433; }
  .stat.debt b { color:#dc2626; }
  .card { background:#fff; border:1px solid #e4e8f0; border-radius:14px; padding:18px;
          box-shadow:0 1px 2px rgba(16,24,40,.04); }
  .card.comb { grid-column:1 / -1; } /* top full-width summary block, wallets in 2 columns below */
  .head { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .ok { color:#0e9f6e; font-size:12px; font-weight:600; }
  .err { color:#dc2626; font-size:12px; font-weight:600; }
  .time { margin-left:auto; color:#8b93a7; font-size:11px; }
  .url { color:#8b93a7; font-size:11px; word-break:break-all; margin:6px 0 10px; }
  .warn { background:#fff7e6; border:1px solid #f0d9a8; color:#8a5a00; padding:10px 14px;
          border-radius:10px; margin-bottom:18px; font-size:13px; }
  .warn code { background:#fff0c7; padding:2px 6px; border-radius:4px; }
  .comb-cols { display:grid; grid-template-columns:1fr 1.2fr 1.4fr; margin-top:2px; }
  .comb-col { padding:0 18px; min-width:0; }
  .comb-col:first-child { padding-left:0; }
  .comb-col + .comb-col { border-left:1px solid #e4e8f0; }
  .rate { display:flex; justify-content:space-between; align-items:baseline; gap:10px; font-size:13px; padding:4px 0; }
  .rate span { color:#5a6478; }
  .rate b, .fng b { font-variant-numeric:tabular-nums; }
  .fng { display:flex; align-items:center; gap:8px; font-size:13px; margin-top:10px; padding-top:10px; border-top:1px dashed #e4e8f0; }
  .fng-dot { width:12px; height:12px; border-radius:50%; flex-shrink:0; }
  .fng-g { display:flex; align-items:center; gap:10px; margin-top:10px; padding-top:10px; border-top:1px dashed #e4e8f0; font-size:12px; font-weight:600; color:#5a6478; }
  @media (max-width:640px) {
    .comb-cols { grid-template-columns:1fr; }
    .comb-col { padding:12px 0; }
    .comb-col + .comb-col { border-left:none; border-top:1px solid #e4e8f0; }
  }
  .total-row { display:flex; align-items:baseline; gap:12px; margin:2px 0 14px; }
  .total { font-size:24px; font-weight:700; }
  .total.big { font-size:30px; }
  .chg { font-size:12px; font-weight:600; }
  .chg.up { color:#0e9f6e; }
  .chg.down { color:#dc2626; }
  .chart-wrap { display:flex; gap:20px; align-items:center; flex-wrap:wrap; margin-bottom:6px; }
  .legend { flex:1; min-width:170px; }
  .li { display:flex; align-items:center; gap:8px; font-size:12px; padding:3px 0; }
  .dot { width:10px; height:10px; border-radius:3px; flex-shrink:0; }
  .lname { color:#5a6478; margin-right:4px; }
  .lpct { color:#1b2433; font-weight:600; }
  .lval { color:#8b93a7; }
  h3.sec { font-size:12px; color:#66718a; margin:14px 0 8px; text-transform:uppercase; letter-spacing:.5px; }
  .arow { display:flex; align-items:center; gap:10px; padding:7px 0; border-top:1px solid #f0f2f7; font-size:12px; }
  .lp { border:1px solid #e8ecf4; border-radius:10px; padding:10px 12px; margin:8px 0; background:#fafbff; }
  .lp-head { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .lp-main { flex:1; min-width:0; }
  .lp-pair b { font-size:13px; }
  .lp-id, .lp-sub { color:#8b93a7; font-size:10px; }
  .lp-id { font-weight:400; }
  .lp-fee { color:#3b6ef5; font-size:11px; font-weight:600; }
  .lp-apy { color:#0e9f6e; font-size:11px; font-weight:600; white-space:nowrap; }
  .lp-total { font-weight:700; font-size:13px; align-self:center; }
  .lp-sec { font-size:10px; color:#8b93a7; text-transform:uppercase; letter-spacing:.5px; margin:8px 0 2px; }
  .lp-apy.down { color:#dc2626; }
  .lp-hf { font-size:11px; font-weight:700; white-space:nowrap; align-self:center; }
  .hf-ok { color:#0e9f6e; }
  .hf-warn { color:#d97706; }
  .hf-bad { color:#dc2626; }
  .lp-toks { margin-top:8px; border-top:1px dashed #e4e8f0; }
  .lp-amt { flex:1; color:#66718a; font-variant-numeric:tabular-nums; }
  .lp-val { color:#1b2433; font-weight:600; font-variant-numeric:tabular-nums; }
  .ic { width:22px; height:22px; border-radius:50%; flex-shrink:0; }
  .ph-ic { background:#eef2f7; color:#66718a; display:flex; align-items:center; justify-content:center; font-size:10px; }
  .aname { width:110px; flex-shrink:0; }
  .aname b { display:block; } .aname span { color:#8b93a7; font-size:10px; }
  .abar { flex:1; background:#eef1f6; height:6px; border-radius:3px; overflow:hidden; }
  .abar-fill { background:#3b6ef5; height:100%; border-radius:3px; }
  .aval { width:74px; text-align:right; color:#1b2433; font-weight:600; }
  .apct { width:48px; text-align:right; color:#8b93a7; }
  .del-asset { border:0; background:transparent; color:#c2c8d4; font-size:13px; line-height:1; cursor:pointer; padding:2px 4px; border-radius:6px; flex-shrink:0; }
  .del-asset:hover { color:#dc2626; background:#fdecec; }
  .srcs { display:flex; gap:8px; margin-top:14px; flex-wrap:wrap; }
  .srcs.top { margin:2px 0 8px; justify-content:flex-end; }
  .src, .refresh { font-size:12px; color:#3b6ef5; text-decoration:none; border:1px solid #dbe3f7;
                   padding:6px 12px; border-radius:8px; background:#fff; cursor:pointer; font-family:inherit; }
  .src:hover, .refresh:hover { background:#f4f7ff; }
  .lp-tok { display:flex; align-items:center; gap:8px; padding:5px 0; font-size:12px; }
  .lp-sym { width:70px; font-weight:600; flex-shrink:0; }
  .loading { color:#8b93a7; padding:40px; text-align:center; }
  .err-msg { color:#dc2626; }
  .bottom-grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-top:16px; align-items:start; }
  @media (max-width:960px) { .bottom-grid { grid-template-columns:1fr; } }
  .rf-wrap { overflow-x:auto; }
  .rf-tbl { width:100%; min-width:520px; border-collapse:collapse; font-size:13px; }
  .rf-tbl th { text-align:left; color:#8b93a7; font-size:11px; text-transform:uppercase; letter-spacing:.5px;
               padding:8px 8px 6px; border-bottom:1px solid #e4e8f0; white-space:nowrap; }
  .rf-tbl td { padding:9px 8px; border-bottom:1px solid #f0f2f7; vertical-align:middle; }
  .rf-tbl tr:last-child td { border-bottom:none; }
  .rf-tbl .num { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .rf-tbl .rf-grp td { padding:12px 8px 4px; border-bottom:none; color:#66718a; font-size:11px; font-weight:700;
                       text-transform:uppercase; letter-spacing:.5px; }
  .rf-tick { font-weight:700; white-space:nowrap; }
  .rf-nm { color:#5a6478; }
  .rf-up { color:#0e9f6e; font-weight:600; }
  .rf-down { color:#dc2626; font-weight:600; }
  .rf-flat { color:#8b93a7; }
  .rf-det { color:#66718a; font-size:12px; }
  .rf-det b { color:#1b2433; font-weight:600; }
  .rf-err { color:#dc2626; font-size:11px; }
  .fp-sub { color:#8b93a7; font-size:12px; margin:-4px 0 2px; }
  .fp-empty { color:#8b93a7; font-size:13px; padding:18px 0; }
  .fp-own { margin-top:14px; padding-top:12px; border-top:1px dashed #e4e8f0; }
  .fp-own-title { font-size:11px; color:#8b93a7; text-transform:uppercase; letter-spacing:.5px; margin-bottom:8px; }
  .fp-own-bar { display:flex; height:12px; border-radius:6px; overflow:hidden; background:#eef1f6; }
  .fp-own-bar .own { background:#3ddc84; height:100%; }
  .fp-own-bar .debt { background:#ff7a9c; height:100%; }
  .fp-own-leg { display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-top:9px; font-size:12px; color:#66718a; }
  .fp-own-leg b { color:#1b2433; }
  .fp-own-leg .fp-val { color:#8b93a7; margin-left:4px; }
  .fp-dot { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:6px; }
</style></head><body>
<div class="wrap">
  <h1>📊 Invest Portfolio</h1>
  <div class="sub"><span id="sub"></span> · updated <span id="upd">…</span> ·
    <button id="refresh" class="refresh">⟳ Refresh now</button>
    <a class="refresh" href="/pools">🔥 Hot Pools</a></div>
  <div id="warn" class="warn" style="display:none"></div>
  <div class="cards" id="cards"><div class="spinner"></div><div class="loading-txt">Loading portfolios…</div></div>
  <div class="bottom-grid">
    <div id="rfWrap"></div>
    <div id="fullWrap"></div>
  </div>
</div>
<script src="/dash.js"></script>
<script src="/dash2.js"></script>
<script src="/dash3.js"></script>
</body></html>`;

export const DASHBOARD_JS = `
var COLORS = ["#7aa2ff","#3ddc84","#ffb454","#ff7a9c","#9b7aff","#5bd3c7","#e05f9e","#8bd450","#ff8a5c","#5c8aff","#d4d450","#b55cd4","#50d4b4","#ff5c5c","#4fd4e0"];
var TYPE_NAMES = { wallet:"Wallet", deposit:"Deposit", loan:"Loan", borrowed:"Borrowed", staked:"Staked", locked:"Locked", vesting:"Vesting", reward:"Reward" };
var CHAIN_NAMES = { ethereum:"Ethereum", arbitrum:"Arbitrum", optimism:"Optimism", base:"Base", polygon:"Polygon", bsc:"BNB Chain", "binance-smart-chain":"BNB Chain", monad:"Monad", avalanche:"Avalanche", solana:"Solana", fantom:"Fantom", linea:"Linea", zksync:"zkSync", mantle:"Mantle", gnosis:"Gnosis", celo:"Celo", xdai:"Gnosis", "avalanche-c":"Avalanche" };

// Zerion → DefiLlama (для ставок APR/TVL)
var DL_CHAINS = { ethereum:"Ethereum", arbitrum:"Arbitrum", optimism:"OP Mainnet", base:"Base", polygon:"Polygon", "binance-smart-chain":"BSC", bsc:"BSC", avalanche:"Avalanche", fantom:"Fantom", linea:"Linea", mantle:"Mantle", monad:"Monad", solana:"Solana", scroll:"Scroll", blast:"Blast", sei:"Sei", zksync:"ZKsync Era", gnosis:"Gnosis", celo:"Celo" };
var DL_PROJ = { "Uniswap V3":"uniswap-v3", "Uniswap V4":"uniswap-v4", "PancakeSwap V3":"pancakeswap-amm-v3", "Aave V3":"aave-v3", "Aave V4":"aave-v4", "Aave V2":"aave-v3", "Morpho":"morpho-blue", "Morpho Blue":"morpho-blue" };
function normSymDL(s){ var t = String(s||"").toUpperCase(); t = t.replace(/\.(E|B|W)$/,""); if (t === "USD₮0" || t === "USDT0") t = "USDT"; return t; }
var RATES = {}; // ключ "Сеть~проект~символ" → { a: apy, t: tvl }
function dlChainOf(chainId){ return DL_CHAINS[chainId]; }
function rItem(chainId, protocol, sym){
  var c = dlChainOf(chainId), p = DL_PROJ[protocol];
  if (!c || !p) return null;
  return c + "~" + p + "~" + normSymDL(sym);
}
function rateFor(chainId, protocol, symbol){ var it = rItem(chainId, protocol, symbol); return it ? RATES[it] : null; }
function pairRate(chainId, protocol, sym1, sym2){
  var c = dlChainOf(chainId), p = DL_PROJ[protocol];
  if (!c || !p) return null;
  var a = normSymDL(sym1), b = normSymDL(sym2);
  return RATES[c + "~" + p + "~PAIR:" + a + "-" + b] || RATES[c + "~" + p + "~PAIR:" + b + "-" + a];
}
function fmtMoney(v) {
  if (v == null) return "—";
  if (v >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
  if (v >= 1e6) return "$" + (v / 1e6).toFixed(2) + "M";
  if (v >= 1e3) return "$" + (v / 1e3).toFixed(1) + "K";
  return "$" + Math.round(v);
}

function esc(s) { return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
// ratesHtml/fngColor определены в DASHBOARD_JS2 (файл /dash2.js, грузится сразу
// после /dash.js в <head>) — к моменту render() после fetch они уже доступны.
function histHtml() { return '<div class="muted">loading…</div>'; } // перерисует DASHBOARD_JS2
// «обновлено X мин назад» (относительное время)
function timeAgo(iso) {
  var ms = Date.now() - new Date(iso).getTime();
  var min = Math.floor(ms / 60000);
  if (min < 1) return "just now";
  if (min < 60) return min + " min ago";
  var h = Math.floor(min / 60);
  if (h < 24) return h + " h " + (min % 60) + " min ago";
  return Math.floor(h / 24) + " days ago";
}
var LAST_UPDATED = null;
var MARKETS = null; // /api/rates: { btcUsd, ethUsd, usdtRub, fng, fngLabel }
function setUpdated(iso) {
  LAST_UPDATED = iso;
  var el = document.getElementById("upd");
  if (el) el.textContent = timeAgo(iso);
}
function fmtUSD(v) {
  if (v == null || isNaN(v)) return "—";
  return "$" + v.toLocaleString("en-US", { maximumFractionDigits: v >= 1000 ? 0 : 2 });
}
function fmtRUB(v) {
  if (v == null || isNaN(v)) return "—";
  return v.toLocaleString("ru-RU", { maximumFractionDigits: v >= 1000 ? 0 : 2 }) + " ₽";
}
function fmtPct(v) { return (Number(v) || 0).toFixed(1) + "%"; }
function shortAddr(a) { return a.slice(0,6) + "…" + a.slice(-4); }
function chainName(id) { return CHAIN_NAMES[id] || id; }
function chgHtml(change) {
  if (change === undefined || change === null) return "";
  var up = change >= 0;
  return '<span class="chg ' + (up ? "up" : "down") + '">' + (up ? "▲" : "▼") + " " + Math.abs(change).toFixed(2) + "% in 24h</span>";
}
function combined(snap) {
  // Нетто-донат: DeFi показываем за вычетом долга (borrowed), чтобы верхняя
  // сумма «All wallets» ВСЕГДА равнялась сумме сегментов доната. Долг — отдельной
  // красной строкой в самари и в карточке кошелька.
  var cats = { stable:0, crypto:0, defi:0, borrowed:0 }, total = 0, num = 0, den = 0;
  snap.wallets.forEach(function(w){
    if (!w.ok || !w.portfolio) return;
    total += w.portfolio.totalUsd || w.portfolio.total || 0; // РФ-кошелёк: total в ₽, для доната totalUsd
    var c = w.categoriesUsd || w.categories || {};
    cats.stable += c.stable || 0;
    cats.crypto += c.crypto || 0;
    cats.defi += c.defi || 0;
    cats.borrowed += c.borrowed || 0;
    var base = w.portfolio.totalUsd || w.portfolio.total || 0;
    var pct = w.portfolio.changes && w.portfolio.changes.percent_1d;
    if (pct !== undefined && base) { num += base * pct; den += base; }
  });
  var defiNet = Math.max(cats.defi - cats.borrowed, 0);
  var top = [
    { label:"Stablecoins", value:cats.stable, color:"#3ddc84" },
    { label:"Crypto", value:cats.crypto, color:"#7aa2ff" },
    { label:"In DeFi (net)", value:defiNet, color:"#ffb454" },
  ].filter(function(e){ return e.value > 0; });
  // Верхняя сумма = сумма сегментов доната (stable + crypto + defi net), чтобы
  // «All wallets» ВСЕГДА совпадала с диаграммой. portfolio.total может
  // отличаться на копейки из-за округлений Zerion — не берём его в сумму.
  total = cats.stable + cats.crypto + defiNet;
  return { total: total, change: den ? num / den : undefined, top: top, cats: cats, defiNet: defiNet };
}
function defiRow(c, fmt) {
  fmt = fmt || fmtUSD;
  c = c || {};
  var defi = c.defi || 0, wallet = (c.stable || 0) + (c.crypto || 0), borrowed = c.borrowed || 0;
  var defiNet = Math.max(defi - borrowed, 0); // нетто: в пулах за вычетом долга
  var assets = defiNet + wallet;
  if (!assets && !borrowed) return "";
  var p = assets ? Math.round(defiNet / assets * 100) : 0;
  var html = '<div class="stats"><span class="stat">💰 In pools: <b>' + fmt(defiNet) + '</b> (' + p + '%)</span>' +
    '<span class="stat">💼 Available: <b>' + fmt(wallet) + '</b></span>';
  if (borrowed > 0) html += '<span class="stat debt">💳 Debt: <b>' + fmt(borrowed) + '</b></span>';
  return html + '</div>';
}
function fmtAmount(v) {
  if (v == null || isNaN(v)) return "—";
  if (v >= 1000) return v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (v >= 1) return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return v.toLocaleString("en-US", { maximumFractionDigits: 6 });
}
function parsePool(name) {
  var m = name.match(/^(.*?)\\s+([^\\s/]+)\\/([^\\s/]+)\\s+Pool\\s+\\(#(\\d+)\\)$/);
  if (!m) return { protocol: name, pair: name, id: "" };
  return { protocol: m[1], pair: m[2] + "/" + m[3], id: "#" + m[4] };
}
var LP_TYPES = { deposit: 1, staked: 1, locked: 1, vesting: 1 };
var LEND_TYPES = { deposit: 1, staked: 1, locked: 1, vesting: 1, loan: 1, borrowed: 1 };
function groupPositions(pos) {
  var pools = {}, lend = {}, fees = {}, regular = [];
  pos.forEach(function(a){
    if (a.type === "reward" && a.pool) {
      fees[a.pool] = (fees[a.pool] || 0) + a.value; // unclaimed position fees
    } else if (a.pool && LP_TYPES[a.type]) {
      var g = pools[a.pool] || (pools[a.pool] = { name: a.pool, protocol: a.protocol, chain: a.chain, tokens: [], total: 0 });
      g.tokens.push(a);
      g.total += a.value;
    } else if (a.protocol && LEND_TYPES[a.type]) {
      var key = a.protocol + "|" + a.chain;
      var l = lend[key] || (lend[key] = { protocol: a.protocol, chain: a.chain, deposits: [], borrows: [], total: 0 });
      (a.type === "loan" || a.type === "borrowed" ? l.borrows : l.deposits).push(a);
      l.total += a.value;
    } else {
      regular.push(a);
    }
  });
  return {
    lp: Object.keys(pools).map(function(k){ return pools[k]; }),
    lend: Object.keys(lend).map(function(k){ return lend[k]; }),
    regular: regular,
    fees: fees,
  };
}
function lpCard(g, fees) {
  var pp = parsePool(g.name);
  var rate = pairRate(g.chain, g.protocol, g.tokens[0].symbol, g.tokens.length > 1 ? g.tokens[1].symbol : g.tokens[0].symbol);
  var pairHtml = esc(pp.pair.split("/").join(" / ")) + (rate && rate.f ? ' <span class="lp-fee">' + esc(rate.f) + "</span>" : "");
  var stats = [];
  if (rate && rate.a > 0) stats.push("APR " + rate.a.toFixed(1) + "%");
  if (rate && rate.t > 0) stats.push("TVL " + fmtMoney(rate.t));
  if (rate && rate.t > 0 && g.total > 0) stats.push("Share " + (g.total / rate.t * 100).toFixed(4) + "%");
  if (fees > 0) stats.push("Fees $" + fees.toFixed(2));
  var sub = esc(pp.protocol) + " · " + chainName(g.chain) + " · LP";
  if (stats.length) sub += " · " + stats.join(" · ");
  var tokens = g.tokens.map(function(t){
    var amt = t.amount != null ? fmtAmount(t.amount) : "—";
    var icon = t.icon
      ? '<img class="ic" src="' + esc(t.icon) + '" alt="" onerror="this.remove()"/>'
      : '<span class="ic ph-ic">' + esc(t.symbol.slice(0,1)) + "</span>";
    return '<div class="lp-tok">' + icon +
      '<span class="lp-sym">' + esc(t.symbol) + "</span>" +
      '<span class="lp-amt">' + amt + "</span>" +
      '<span class="lp-val">' + fmtUSD(t.value) + "</span></div>";
  }).join("");
  return '<div class="lp">' +
    '<div class="lp-head"><div class="lp-main"><div class="lp-pair"><b>' + pairHtml + '</b> <span class="lp-id">' + esc(pp.id) + "</span></div>" +
    '<div class="lp-sub">' + sub + "</div></div>" +
    '<div class="lp-total">' + fmtUSD(g.total) + "</div></div>" +
    '<div class="lp-toks">' + tokens + "</div></div>";
}
function lendingCard(l, health) {
  var row = function(a, borrow){
    var apy = rateFor(l.chain, l.protocol, a.symbol);
    var apyHtml = apy && apy.a > 0
      ? '<span class="lp-apy' + (borrow ? " down" : "") + '">' + apy.a.toFixed(2) + "%</span>"
      : "";
    var icon = a.icon
      ? '<img class="ic" src="' + esc(a.icon) + '" alt="" onerror="this.remove()"/>'
      : '<span class="ic ph-ic">' + esc(a.symbol.slice(0,1)) + "</span>";
    var amt = a.amount != null ? fmtAmount(a.amount) : "—";
    return '<div class="lp-tok">' + icon +
      '<span class="lp-sym">' + esc(a.symbol) + "</span>" +
      '<span class="lp-amt">' + amt + "</span>" + apyHtml +
      '<span class="lp-val">' + fmtUSD(a.value) + "</span></div>";
  };
  var hfHtml = "";
  if (health && health.hasDebt && /aave/i.test(l.protocol)) {
    var cls = health.hf >= 1.5 ? "hf-ok" : health.hf >= 1.1 ? "hf-warn" : "hf-bad";
    hfHtml = '<span class="lp-hf ' + cls + '">Health ' + health.hf.toFixed(2) + "</span>";
  }
  var html = '<div class="lp"><div class="lp-head"><div class="lp-main"><div class="lp-pair"><b>' + esc(l.protocol) + "</b></div>" +
    '<div class="lp-sub">' + chainName(l.chain) + "</div></div>" +
    hfHtml +
    '<div class="lp-total">' + fmtUSD(l.total) + "</div></div>";
  if (l.deposits.length) html += '<div class="lp-sec">Deposits</div>' + l.deposits.map(function(a){ return row(a, false); }).join("");
  if (l.borrows.length) html += '<div class="lp-sec">Borrows</div>' + l.borrows.map(function(a){ return row(a, true); }).join("");
  return html + "</div>";
}
function walletCard(w, wi) {
  var fmt = w.currency === "RUB" ? fmtRUB : fmtUSD; // Russian Stocks — в рублях
  if (!w.ok) {
    return '<div class="card"><div class="head"><b>' + esc(w.name) + '</b> <span class="err">ERR</span>' +
      '<span class="time">' + timeAgo(w.checkedAt) + "</span></div>" +
      srcLinks(w, "top") +
      '<div class="url">' + esc(w.address) + "</div>" +
      '<div class="err-msg">' + esc(w.error) + "</div></div>";
  }
  var pf = w.portfolio, change = pf.changes && pf.changes.percent_1d;
  var grouped = groupPositions(w.positions);
  var assetsTotal = w.positions.reduce(function(s,a){ return s + a.value; }, 0) || 1;
  var lpCards = grouped.lp.map(function(g){ return lpCard(g, grouped.fees[g.name] || 0); }).join("");
  var lendCards = grouped.lend.map(function(l){ return lendingCard(l, w.health); }).join("");
  var rows = grouped.regular.slice(0, 10).map(function(a){
    var pct = a.value / assetsTotal * 100;
    var icon = a.icon
      ? '<img class="ic" src="' + esc(a.icon) + '" alt="" onerror="this.remove()"/>'
      : '<span class="ic ph-ic">' + esc(a.symbol.slice(0,1)) + "</span>";
    var sub = [chainName(a.chain), TYPE_NAMES[a.type] || a.type, a.protocol].filter(Boolean).join(" · ");
    return '<div class="arow">' + icon +
      '<div class="aname"><b>' + esc(a.symbol) + "</b><span>" + esc(sub) + "</span></div>" +
      '<div class="abar"><div class="abar-fill" style="width:' + Math.max(pct, 0.4) + '%"></div></div>' +
      '<div class="aval">' + fmt(a.value) + '</div><div class="apct">' + pct.toFixed(1) + "%</div>" +
      (a.manualId ? '<button class="del-asset" data-mid="' + esc(a.manualId) + '" title="Delete asset">✕</button>' : "") + "</div>";
  }).join("");
  return '<div class="card"><div class="head"><b>' + esc(w.name) + '</b> <span class="ok">' + (pf.total ? "OK" : "0") + "</span>" +
    '<span class="time">' + timeAgo(w.checkedAt) + "</span></div>" +
    srcLinks(w, "top") +
    '<div class="url">' + esc(w.address) + " · " + shortAddr(w.address) + "</div>" +
    '<div class="total-row"><span class="total">' + fmt(pf.total) + "</span> " + chgHtml(change) + "</div>" +
    defiRow(w.categories, fmt) +
    '<h3 class="sec">Assets</h3>' + (lpCards + lendCards + rows || '<div class="err-msg">no assets</div>') + "</div>";
}
function srcLinks(w, cls) {
  var links = (w.sources || []).map(function(s){
    return '<a class="src" href="' + esc(s.url) + '" target="_blank" rel="noopener">↗ ' + esc(s.name) + "</a>";
  }).join("");
  if (!links) return "";
  return '<div class="srcs' + (cls ? " " + cls : "") + '">' + links + "</div>";
}
function render(snap) {
  document.getElementById("sub").textContent = location.hostname;
  setUpdated(snap.updatedAt);
  var warn = document.getElementById("warn");
  if (snap.error) {
    warn.style.display = "block";
    warn.innerHTML = "⚠️ " + esc(snap.error) + " — set the key via <code>wrangler secret put ZERION_API_KEY</code> and press Refresh";
  }
  var c = combined(snap), html = "";
  if (c.total) {
    html += '<div class="card comb"><div class="head"><b>All wallets</b> <span class="ok">OK</span>' +
      '<span class="time">' + timeAgo(snap.updatedAt) + "</span></div>" +
      '<div class="comb-cols">' +
      ratesHtml(MARKETS) +
      '<div class="comb-col"><div class="total-row"><span class="total big">' + fmtUSD(c.total) + "</span> " + chgHtml(c.change) + "</div>" +
      defiRow(c.cats) +
      '<div class="chart-wrap">' + donut(c.top, 210, 28) + '<div class="legend">' + legend(c.top) + "</div></div></div>" +
      '<div class="comb-col" id="histCol"><h3 class="sec">Portfolio history</h3><div id="histChart"></div></div>' +
      "</div></div>";
  }
  snap.wallets.forEach(function(w, i){ html += walletCard(w, i); });
  document.getElementById("cards").innerHTML = html || '<div class="loading">no data</div>';
}
document.getElementById("refresh").addEventListener("click", function(){
  fetch("/api/refresh").then(function(){ location.reload(); });
});
// Удаление ручного актива (кнопка ✕ в строке актива)
document.addEventListener("click", function (e) {
  var b = e.target && e.target.closest ? e.target.closest(".del-asset") : null;
  if (!b) return;
  var id = b.getAttribute("data-mid");
  if (!id || !confirm("Delete this asset?")) return;
  fetch("/api/manual?id=" + encodeURIComponent(id), { method: "DELETE" })
    .then(function () { return fetch("/api/refresh"); })
    .then(function () { location.reload(); })
    .catch(function () { location.reload(); });
});
Promise.all([
  fetch("/api/data").then(function(r){ return r.json(); }),
  fetch("/api/rates").then(function(r){ return r.json(); }).catch(function(){ return null; }),
]).then(function(arr){
  var snap = arr[0];
  MARKETS = arr[1];
  var want = {};
  var add = function(it){ if (it) want[it] = 1; };
  var pools = {};
  (snap.wallets || []).forEach(function(w){
    (w.positions || []).forEach(function(p){
      if (p.pool && LP_TYPES[p.type]) (pools[p.pool] = pools[p.pool] || []).push(p);
      if (p.protocol && DL_PROJ[p.protocol]) add(rItem(p.chain, p.protocol, p.symbol));
    });
  });
  Object.keys(pools).forEach(function(k){
    var t = pools[k];
    if (t.length < 2) return;
    var c = dlChainOf(t[0].chain), p = DL_PROJ[t[0].protocol];
    if (!c || !p) return;
    var a = normSymDL(t[0].symbol), b = normSymDL(t[1].symbol);
    add(c + "~" + p + "~PAIR:" + a + "-" + b);
    add(c + "~" + p + "~PAIR:" + b + "-" + a);
  });
  var q = Object.keys(want);
  if (!q.length) { render(snap); return; }
  return fetch("/api/defirates?q=" + encodeURIComponent(q.join(",")))
    .then(function(r){ return r.json(); })
    .then(function(m){
      RATES = m || {};
      render(snap);
    });
}).catch(function(e){
  document.getElementById("cards").innerHTML = '<div class="loading">Load error: ' + esc(e.message) + "</div>";
});
setInterval(function(){ if (LAST_UPDATED) setUpdated(LAST_UPDATED); }, 30000);
`;


// ================= DASHBOARD_JS2 (график истории + ручные активы) =================
// Подключается отдельно: /dash2.js. Использует глобалы из /dash.js (esc, fmtUSD,
// fmtRUB, timeAgo). Всё запускается после render() из /dash.js — поэтому слушаем
// загрузку DOM и данные тянутся независимо.
export const DASHBOARD_JS2 = `
// ===== функции блока Markets (курсы) — переехали сюда из /dash.js, чтобы он
// не превышал лимит ответа; вызываются из render() (после fetch — /dash2.js уже загружен)
function fngColor(v) {
  if (v == null) return "#8b93a7";
  if (v < 25) return "#dc2626";
  if (v < 45) return "#f97316";
  if (v < 55) return "#d97706";
  if (v < 75) return "#84cc16";
  return "#0e9f6e";
}
// Круговой индикатор страха и жадности (как на Dropstab): кольцо 0–100,
// сегмент по значению, цвет по шкале, число и подпись в центре.
function fngGauge(v, label) {
  if (v == null) return '<div class="fng">F&G —</div>';
  var R = 26, C = 2 * Math.PI * R, frac = Math.max(0, Math.min(100, v)) / 100;
  var col = fngColor(v);
  return '<div class="fng-g"><svg viewBox="0 0 64 64" width="64" height="64">' +
    '<circle cx="32" cy="32" r="' + R + '" fill="none" stroke="#eef1f6" stroke-width="7"/>' +
    '<circle cx="32" cy="32" r="' + R + '" fill="none" stroke="' + col + '" stroke-width="7" stroke-linecap="round" ' +
    'stroke-dasharray="' + (frac * C).toFixed(1) + " " + C.toFixed(1) + '" transform="rotate(-90 32 32)"/>' +
    '<text x="32" y="35" text-anchor="middle" font-size="17" font-weight="700" fill="#1b2433">' + v + "</text>" +
    '<text x="32" y="47" text-anchor="middle" font-size="8.5" fill="' + col + '">' + esc(label) + "</text>" +
    '</svg><span>Fear &amp; Greed</span></div>';
}
function ratesHtml(r) {
  var rows = "", c = function (lbl, v, f) { return v ? '<div class="rate"><span>' + lbl + "</span><b>" + f(v) + "</b></div>" : ""; };
  rows += c("₿ Bitcoin", r.btcUsd, fmtUSD) + c("Ξ Ethereum", r.ethUsd, fmtUSD);
  rows += c("₮ USDT→₽", r.usdtRub, fmtRUB) + c("₮ USDC→₽", r.usdcRub, fmtRUB);
  rows += c("$ USD (CBR)", r.usdRub, fmtRUB) + c("€ EUR (CBR)", r.eurRub, fmtRUB) + c("£ GBP (CBR)", r.gbpRub, fmtRUB);
  if (r && r.totalMcap) rows += '<div class="rate"><span>🌐 Total Mkt Cap</span><b>' + fmtMcap(r.totalMcap) + "</b></div>";
  var fng = (r && r.fng != null) ? fngGauge(r.fng, r.fngLabel) : "";
  return '<div class="comb-col"><h3 class="sec">Markets</h3>' + rows + fng +
    '<div id="mcapChart"></div></div>';
}
// Общая капитализация в $T/$B + спарклайн (история mcap из /api/history)
function fmtMcap(v) {
  if (v == null) return "—";
  if (v >= 1e12) return "$" + (v / 1e12).toFixed(2) + "T";
  if (v >= 1e9) return "$" + (v / 1e9).toFixed(1) + "B";
  return "$" + Math.round(v / 1e6) + "M";
}
function mcapHtml() {
  var el = document.getElementById("mcapChart");
  if (!el) return;
  fetch("/api/history?days=7")
    .then(function (r) { return r.json(); })
    .then(function (hist) {
      var pts = (hist || []).filter(function (p) { return p.mcap != null; });
      if (pts.length < 2) { el.innerHTML = ""; return; }
      el.innerHTML = spark2(pts);
    })
    .catch(function () { el.innerHTML = ""; });
}
function spark2(pts) {
  var W = 300, H = 56, P = 4;
  var vals = pts.map(function (p) { return p.mcap; });
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  var span = max - min || 1;
  var x = function (i) { return P + (W - 2 * P) * i / (pts.length - 1); };
  var y = function (v) { return H - P - (H - 2 * P) * (v - min) / span; };
  var ptsStr = vals.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); });
  var up = vals[vals.length - 1] >= vals[0];
  return '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="' + H + '" style="display:block;margin-top:6px">' +
    '<polyline points="' + ptsStr.join(" ") + '" fill="none" stroke="' + (up ? "#3b6ef5" : "#dc2626") + '" stroke-width="1.5"/>' +
    "</svg>";
}
// --- Донат и легенда (переехали из /dash.js — вызываются из render после fetch) ---
function donut(entries, size, thickness) {
  var total = entries.reduce(function(s,e){ return s + e.value; }, 0);
  if (!total || !entries.length) return "";
  var r = (size - thickness) / 2, c = 2 * Math.PI * r, cx = size/2, cy = size/2, offset = 0, segs = "";
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i], frac = e.value / total, dash = frac * c;
    segs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + e.color + '" stroke-width="' + thickness + '" stroke-dasharray="' + dash + " " + (c - dash) + '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 ' + cx + " " + cy + ')"/>';
    offset += dash;
  }
  var center = total >= 1000 ? "$" + Math.round(total).toLocaleString("en-US") : "$" + total.toFixed(2);
  return '<svg viewBox="0 0 ' + size + " " + size + '" width="' + size + '" height="' + size + '" style="flex-shrink:0">' +
    '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#eef1f6" stroke-width="' + thickness + '"/>' +
    segs +
    '<text x="' + cx + '" y="' + (cy - 3) + '" text-anchor="middle" fill="#1b2433" font-size="17" font-weight="700">' + center + "</text>" +
    '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" fill="#8b93a7" font-size="12">total</text></svg>';
}
function legend(entries) {
  var total = entries.reduce(function(s,e){ return s + e.value; }, 0) || 1;
  return entries.map(function(e){
    return '<div class="li"><span class="dot" style="background:' + e.color + '"></span>' +
      '<span class="lname">' + esc(e.label) + '</span>' +
      '<span class="lpct">' + fmtPct(e.value / total * 100) + '</span>' +
      '<span class="lval">' + fmtUSD(e.value) + "</span></div>";
  }).join("");
}
// --- График истории стоимости портфеля ---
function histHtml() {
  var el = document.getElementById("histChart");
  if (!el) return;
  fetch("/api/history")
    .then(function (r) { return r.json(); })
    .then(function (hist) {
      if (!hist || hist.length < 2) { el.innerHTML = '<div class="muted">no history yet</div>'; return; }
      el.innerHTML = spark(hist);
    })
    .catch(function () { el.innerHTML = '<div class="muted">history unavailable</div>'; });
}
function spark(hist) {
  var W = 260, H = 110, P = 6;
  var vals = hist.map(function (p) { return p.total; });
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  var span = max - min || 1;
  var x = function (i) { return P + (W - 2 * P) * i / (vals.length - 1); };
  var y = function (v) { return H - P - (H - 2 * P) * (v - min) / span; };
  var pts = vals.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); });
  var last = vals[vals.length - 1];
  var first = vals[0];
  var chg = ((last - first) / first * 100).toFixed(1);
  var up = last >= first;
  var fill = 'M' + x(0).toFixed(1) + "," + (H - P) + " L" + pts.join(" L") + " L" + x(vals.length - 1).toFixed(1) + "," + (H - P) + " Z";
  var startT = hist[0].t, endT = hist[hist.length - 1].t;
  var days = ((endT - startT) / 86400000).toFixed(0);
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" style="display:block">' +
    '<defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + (up ? "#3ddc84" : "#ff7a9c") + '" stop-opacity=".35"/>' +
    '<stop offset="1" stop-color="' + (up ? "#3ddc84" : "#ff7a9c") + '" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="' + fill + '" fill="url(#hg)"/>' +
    '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + (up ? "#0e9f6e" : "#dc2626") + '" stroke-width="2" stroke-linejoin="round"/>' +
    '</svg>' +
    '<div class="rate" style="margin-top:6px"><span>' + days + ' days · ' + fmtUSD(first) + ' → ' + fmtUSD(last) + '</span>' +
    '<b style="color:' + (up ? "#0e9f6e" : "#dc2626") + '">' + (up ? "▲" : "▼") + " " + chg + "%</b></div>";
}

// --- Ручные активы (Other assets) ---
function manualHtml() {
  var cards = document.querySelectorAll(".card");
  var rs = null;
  cards.forEach(function (c) {
    if (c.querySelector(".head b") && c.querySelector(".head b").textContent === "Other assets") rs = c;
  });
  if (!rs) return;
  var sec = rs.querySelector(".sec");
  if (!sec) return;
  // кнопка «+ Add asset» под заголовком Assets
  var btn = document.createElement("button");
  btn.className = "src";
  btn.textContent = "➕ Add asset";
  btn.style.marginTop = "8px";
  btn.onclick = function () { form.classList.toggle("hidden"); };
  sec.parentNode.insertBefore(btn, sec.nextSibling);
  // форма: название актива + стоимость в ₽
  var form = document.createElement("div");
  form.className = "manual-form hidden";
  form.innerHTML = '<input class="mf" placeholder="Asset name (e.g. Gold)" id="mfName">' +
    '<input class="mf" type="number" placeholder="Value ₽" id="mfVal">' +
    '<button class="src" id="mfSave">Save</button>' +
    '<div class="muted" id="mfMsg"></div>';
  btn.parentNode.insertBefore(form, btn.nextSibling);
  document.getElementById("mfSave").onclick = function () {
    var body = {
      name: document.getElementById("mfName").value.trim(),
      value: parseFloat(document.getElementById("mfVal").value),
    };
    if (!body.name || !(body.value > 0)) {
      document.getElementById("mfMsg").textContent = "enter name and value";
      return;
    }
    fetch("/api/manual", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.ok) location.reload();
      else document.getElementById("mfMsg").textContent = "error: " + (j.error || "?");
    });
  };
}
`;

// ================= DASHBOARD_JS3 (нижний блок: Russian Instruments + Full Portfolio) =================
// Отдельный файл /dash3.js: функции из /dash.js (esc, fmtUSD, timeAgo) и /dash2.js
// уже загружены; здесь же стартует поллинг startDash2().
export const DASHBOARD_JS3 = `

// --- РФ-инструменты (watchlist MOEX, /api/rf) ---
var RF_GROUPS = [["stocks", "Stocks"], ["bonds", "Bonds"], ["pifs", "Funds (iNAV)"]];
function rfBig(v) {
  if (v == null || isNaN(v)) return "—";
  if (v >= 1e12) return "₽" + (v / 1e12).toFixed(2) + "T";
  if (v >= 1e9) return "₽" + (v / 1e9).toFixed(1) + "B";
  if (v >= 1e6) return "₽" + (v / 1e6).toFixed(1) + "M";
  return "₽" + Math.round(v);
}
function rfChg(v) {
  if (v == null || isNaN(v)) return '<span class="rf-flat">—</span>';
  var up = v >= 0;
  return '<span class="' + (up ? "rf-up" : "rf-down") + '">' + (up ? "▲" : "▼") + " " + Math.abs(v).toFixed(2) + "%</span>";
}
function rfPrice(it) {
  if (it.error) return "—";
  if (it.klass === "bonds") {
    return it.last != null ? Number(it.last).toLocaleString("en-US", { maximumFractionDigits: 3 }) + "%" : "—";
  }
  var p = it.last != null ? it.last : it.klass === "pifs" ? it.currentValue : it.prev;
  return p != null ? Number(p).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " ₽" : "—";
}
function rfDet(it) {
  if (it.error) return '<span class="rf-err">' + esc(it.error) + "</span>";
  if (it.klass === "stocks") return it.cap ? "Cap " + rfBig(it.cap) : "";
  if (it.klass === "bonds") {
    var b = [];
    if (it.yield != null) b.push("YTM <b>" + Number(it.yield).toFixed(2) + "%</b>");
    if (it.coupon != null) b.push("Coupon " + Number(it.coupon).toFixed(2) + " ₽");
    if (it.matDate) b.push(String(it.matDate).split("-").reverse().join("."));
    return b.join(" · ");
  }
  var p = [];
  if (it.monthPct != null) p.push("1M " + rfChg(it.monthPct));
  if (it.yearPct != null) p.push("1Y " + rfChg(it.yearPct));
  return p.join(" · ");
}
function rfRow(it) {
  return '<tr><td class="rf-tick">' + esc(it.secid || "?") + "</td>" +
    '<td class="rf-nm">' + esc(it.name || "") + "</td>" +
    '<td class="num">' + rfPrice(it) + "</td>" +
    '<td class="num">' + rfChg(it.changePct) + "</td>" +
    '<td class="rf-det">' + rfDet(it) + "</td></tr>";
}
function rfHtml() {
  var box = document.getElementById("rfWrap");
  if (!box) return;
  fetch("/api/rf")
    .then(function (r) { return r.json(); })
    .then(function (d) {
      var items = (d && d.items) || [];
      if (!items.length) { box.innerHTML = ""; return; }
      var body = "";
      RF_GROUPS.forEach(function (g) {
        var list = items.filter(function (it) { return it.klass === g[0]; });
        if (!list.length) return;
        body += '<tr class="rf-grp"><td colspan="5">' + g[1] + " · " + list.length + "</td></tr>";
        body += list.map(rfRow).join("");
      });
      box.innerHTML = '<div class="card comb"><div class="head"><b>🇷🇺 Russian Instruments</b> ' +
        '<span class="ok">MOEX</span><span class="time">updated ' + timeAgo(d.updatedAt) + "</span></div>" +
        '<div class="rf-wrap" style="margin-top:6px"><table class="rf-tbl"><thead><tr>' +
        '<th>Ticker</th><th>Name</th><th class="num">Price</th><th class="num">1D</th><th>Details</th>' +
        "</tr></thead><tbody>" + body + "</tbody></table></div></div>";
    })
    .catch(function () { box.innerHTML = ""; });
}

// --- Full Portfolio: общий обзор (стоимость, изменение, график за 30 дней, свои/заёмные) ---
function fpSpark(hist) {
  var W = 520, H = 170, P = 10;
  var vals = hist.map(function (p) { return p.total; });
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  var span = max - min || 1;
  var x = function (i) { return P + (W - 2 * P) * i / (vals.length - 1); };
  var y = function (v) { return H - P - (H - 2 * P) * (v - min) / span; };
  var pts = vals.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); });
  var up = vals[vals.length - 1] >= vals[0];
  var col = up ? "#0e9f6e" : "#dc2626";
  var grad = up ? "#3ddc84" : "#ff7a9c";
  var base = "M" + x(0).toFixed(1) + "," + (H - P) + " L" + pts.join(" L") +
    " L" + x(vals.length - 1).toFixed(1) + "," + (H - P) + " Z";
  return '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" style="display:block;margin-top:8px">' +
    '<defs><linearGradient id="fpg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + grad + '" stop-opacity=".32"/>' +
    '<stop offset="1" stop-color="' + grad + '" stop-opacity="0"/></linearGradient></defs>' +
    '<line x1="' + P + '" y1="' + y(max).toFixed(1) + '" x2="' + (W - P) + '" y2="' + y(max).toFixed(1) + '" stroke="#eef1f6" stroke-dasharray="3 4"/>' +
    '<line x1="' + P + '" y1="' + y(min).toFixed(1) + '" x2="' + (W - P) + '" y2="' + y(min).toFixed(1) + '" stroke="#eef1f6" stroke-dasharray="3 4"/>' +
    '<path d="' + base + '" fill="url(#fpg)"/>' +
    '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<circle cx="' + x(vals.length - 1).toFixed(1) + '" cy="' + y(vals[vals.length - 1]).toFixed(1) + '" r="4" fill="' + col + '"/>' +
    "</svg>";
}
function fpHtml() {
  var box = document.getElementById("fullWrap");
  if (!box) return;
  Promise.all([
    fetch("/api/history?days=30").then(function (r) { return r.json(); }),
    fetch("/api/data").then(function (r) { return r.json(); }).catch(function () { return null; }),
  ]).then(function (arr) {
    var hist = (arr[0] || []).filter(function (p) { return p && p.total != null; });
    var snap = arr[1];
    var comb = snap && snap.wallets && snap.wallets.length ? combined(snap) : null;
    var html = '<div class="card comb"><div class="head"><b>Full Portfolio</b> <span class="ok">ALL</span>' +
      (hist.length ? '<span class="time">updated ' + timeAgo(new Date(hist[hist.length - 1].t).toISOString()) + "</span>" : "") +
      "</div>";
    if (hist.length < 2) {
      html += '<div class="fp-empty">Not enough history yet — points are collected every ~15 min.</div>';
    } else {
      var first = hist[0].total, last = hist[hist.length - 1].total;
      var shown = comb && comb.total ? comb.total : last;
      var diff = last - first, pct = first ? diff / first * 100 : 0;
      var up = diff >= 0;
      var spanDays = Math.max(1, Math.round((hist[hist.length - 1].t - hist[0].t) / 86400000));
      html += '<div class="total-row"><span class="total big">' + fmtUSD(shown) + "</span> " +
        '<span class="chg ' + (up ? "up" : "down") + '">' + (up ? "▲ +" : "▼ −") + Math.abs(pct).toFixed(2) + "%</span></div>" +
        '<div class="fp-sub">' + (up ? "+" : "−") + fmtUSD(Math.abs(diff)) + " over " + spanDays + " day" + (spanDays === 1 ? "" : "s") +
        " · " + fmtUSD(first) + " → " + fmtUSD(last) + "</div>" +
        fpSpark(hist);
    }
    // Инфографика: свои средства vs заёмные (borrowed). Own = нетто-стоимость портфеля.
    if (comb) {
      var borrowed = comb.cats.borrowed || 0;
      var own = comb.total || 0;
      var gross = own + borrowed;
      if (gross > 0) {
        var ownPct = own / gross * 100, borPct = borrowed / gross * 100;
        html += '<div class="fp-own"><div class="fp-own-title">Funds structure</div>' +
          '<div class="fp-own-bar">' +
          '<div class="own" style="width:' + ownPct.toFixed(2) + '%"></div>' +
          '<div class="debt" style="width:' + borPct.toFixed(2) + '%"></div></div>' +
          '<div class="fp-own-leg">' +
          '<div><span class="fp-dot" style="background:#3ddc84"></span>Own funds <b>' + ownPct.toFixed(1) + "%</b>" +
          '<span class="fp-val">' + fmtUSD(own) + "</span></div>" +
          '<div><span class="fp-dot" style="background:#ff7a9c"></span>Borrowed <b>' + borPct.toFixed(1) + "%</b>" +
          '<span class="fp-val">' + fmtUSD(borrowed) + "</span></div>" +
          "</div></div>";
      }
    }
    html += "</div>";
    box.innerHTML = html;
  }).catch(function () {});
}

// Контейнеры (история, карточка Other assets) создаёт render() из /dash.js
// ПОСЛЕ fetch /api/data — поэтому ждём их появления поллингом (раз в 300мс).
function startDash2() {
  rfHtml();
  fpHtml();
  var n = 0, histDone = false, manDone = false, mcapDone = false;
  var iv = setInterval(function () {
    n++;
    if (!histDone && document.getElementById("histChart")) { histHtml(); histDone = true; }
    if (!mcapDone && document.getElementById("mcapChart")) { mcapHtml(); mcapDone = true; }
    if (!manDone && document.querySelector("#cards .card")) { manualHtml(); manDone = true; }
    if ((histDone && manDone && mcapDone) || n > 30) clearInterval(iv);
  }, 300);
}
startDash2();
`;
