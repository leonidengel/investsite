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
  .head { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .ok { color:#0e9f6e; font-size:12px; font-weight:600; }
  .err { color:#dc2626; font-size:12px; font-weight:600; }
  .time { margin-left:auto; color:#8b93a7; font-size:11px; }
  .wtime { color:#8b93a7; font-size:11px; margin:2px 0 3px; }
  .url { color:#8b93a7; font-size:11px; word-break:break-all; margin:6px 0 10px; }
  .warn { background:#fff7e6; border:1px solid #f0d9a8; color:#8a5a00; padding:10px 14px;
          border-radius:10px; margin-bottom:18px; font-size:13px; }
  .warn code { background:#fff0c7; padding:2px 6px; border-radius:4px; }
  .top-row { grid-column:1 / -1; display:grid; grid-template-columns:repeat(2, 1fr); gap:16px; }
  .top-card { min-width:0; }
  .top-card > h3.sec:first-child { margin-top:0; }
  .top-card:first-child { display:flex; flex-direction:column; }
  #fullCol { display:flex; flex-direction:column; flex:1; min-height:0; }
  #fullCol > h3.sec:first-child { margin-top:0; }
  .aw-bottom { margin-top:10px; padding-top:12px; border-top:1px dashed #e4e8f0; }
  .aw-bottom .pb-wrap { border-top:0; padding-top:0; margin-top:10px; }
  .rate { display:flex; justify-content:space-between; align-items:baseline; gap:10px; font-size:13px; padding:4px 0; }
  .rate span { color:#5a6478; }
  .rate b { font-variant-numeric:tabular-nums; }
  .mk-widgets { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:2px 0 10px; }
  .mk-widget { background:#fff; border:1px solid #e8ecf4; border-radius:12px; padding:9px 10px; min-height:118px; min-width:0;
               display:flex; flex-direction:column; box-shadow:0 1px 2px rgba(16,24,40,.04); }
  .mk-w-label { font-size:11px; color:#8b93a7; font-weight:600; margin-bottom:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mk-w-val { display:flex; align-items:baseline; gap:5px; flex-wrap:wrap; }
  .mk-w-val b { font-size:16px; font-variant-numeric:tabular-nums; }
  .mk-w-chg { font-size:11px; font-weight:600; white-space:nowrap; }
  .mk-w-chg.up { color:#0e9f6e; } .mk-w-chg.down { color:#dc2626; }
  .mk-w-chart { margin-top:auto; min-height:24px; }
  .mk-w-fng { display:flex; align-items:center; justify-content:space-between; gap:6px; flex:1; }
  .mk-fng-l { min-width:0; }
  .mk-fng-l b { display:block; font-size:12px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mk-fng-l span { display:block; font-size:10px; color:#8b93a7; margin-top:2px; white-space:nowrap; }
  .mk-fng-ring { position:relative; width:40px; height:40px; flex-shrink:0; display:flex; align-items:center; justify-content:center; }
  .mk-fng-ring svg { position:absolute; inset:0; }
  .mk-fng-ring b { position:relative; font-size:14px; font-weight:700; }
  .mk-fng-hist { display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-top:6px; padding:4px 6px; border-radius:8px; background:#f8fafc; }
  .mk-fng-hist div { display:flex; flex-direction:column; min-width:0; }
  .mk-fng-hist b { font-size:12px; }
  .mk-fng-hist span { font-size:10px; color:#8b93a7; white-space:nowrap; }
  .mk-w-na { color:#8b93a7; font-size:12px; padding:10px 0; }
  @media (max-width:640px) {
    .top-row { grid-template-columns:1fr; }
    .top-card:first-child { order:2; } /* мобильная версия: Markets первым, Full Portfolio вторым */
    .top-card:last-child { order:1; }
    .pb-legend { position:static; height:auto; display:flex; flex-direction:column; gap:4px; }
    .pb-leg { position:static; }
  }
  .total-row { display:flex; align-items:baseline; gap:12px; margin:2px 0 14px; }
  .total { font-size:24px; font-weight:700; }
  .total.big { font-size:30px; }
  .chg { font-size:12px; font-weight:600; }
  .chg.up { color:#0e9f6e; }
  .chg.down { color:#dc2626; }
  .pb-wrap { margin-top:12px; padding-top:12px; border-top:1px dashed #e4e8f0; }
  .pb-bar { display:flex; height:52px; border-radius:10px; overflow:hidden; background:#eef1f6; }
  .pb-seg { height:100%; min-width:2px; display:flex; align-items:center; justify-content:center;
            color:#fff; font-size:11px; font-weight:700; white-space:nowrap; overflow:hidden; text-shadow:0 1px 1px rgba(0,0,0,.15); }
  .pb-legend { position:relative; height:18px; margin-top:10px; font-size:12px; color:#66718a; }
  .pb-leg { position:absolute; top:0; display:flex; align-items:center; gap:6px; white-space:nowrap; }
  .pb-dot { width:9px; height:9px; border-radius:50%; flex-shrink:0; }
  .pb-leg b { color:#1b2433; }
  .pb-foot { display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-top:8px; font-size:11px; color:#8b93a7; }
  .pb-foot b { color:#1b2433; }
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
  .del-asset { border:1px solid #e4e8f0; background:#fff; color:#98a2b3; font-size:11px; line-height:1; cursor:pointer;
               padding:4px 7px; border-radius:7px; flex-shrink:0; font-family:inherit; }
  .del-asset:hover { color:#dc2626; border-color:#f3b4b4; background:#fdecec; }
  .man-chk { width:14px; height:14px; accent-color:#3b6ef5; cursor:pointer; flex-shrink:0; margin:0; }
  .arow.excluded { opacity:.45; }
  .srcs { display:flex; gap:8px; margin-top:14px; flex-wrap:wrap; }
  .srcs.top { margin:0 0 0 auto; justify-content:flex-end; flex-wrap:nowrap; }
  .src, .refresh { font-size:12px; color:#3b6ef5; text-decoration:none; border:1px solid #dbe3f7;
                   padding:6px 12px; border-radius:8px; background:#fff; cursor:pointer; font-family:inherit; }
  .src:hover, .refresh:hover { background:#f4f7ff; }
  .refresh:disabled { opacity:.6; cursor:default; }
  .nav-btn { font-size:12px; color:#3b6ef5; text-decoration:none; border:1px solid #dbe3f7; padding:6px 12px;
             border-radius:8px; background:#fff; font-family:inherit; }
  .nav-btn:hover { background:#f4f7ff; }
  .nav-btn.active { background:#3b6ef5; color:#fff; border-color:#3b6ef5; font-weight:600; }
  .nav-btn.active:hover { background:#3b6ef5; }
  .lp-tok { display:flex; align-items:center; gap:8px; padding:5px 0; font-size:12px; }
  .lp-sym { width:70px; font-weight:600; flex-shrink:0; }
  .loading { color:#8b93a7; padding:40px; text-align:center; }
  .err-msg { color:#dc2626; }
  .fp-head { display:flex; align-items:baseline; justify-content:space-between; gap:6px 12px; flex-wrap:wrap; margin:0 0 6px; }
  .fp-head .total-row { margin:0; }
  .fp-sub { color:#8b93a7; font-size:12px; margin:0; }
  .fp-head .fp-sub { text-align:right; flex:1; min-width:150px; }
  .fp-chart { flex:1; min-height:64px; display:flex; margin-bottom:2px; }
  .fp-chart svg { width:100%; height:100%; display:block; }
  .fp-empty { color:#8b93a7; font-size:13px; padding:18px 0; }
</style></head><body>
<div class="wrap">
  <h1>📊 Invest Portfolio</h1>
  <div class="sub"><span id="sub"></span> · updated <span id="upd">…</span> ·
    <button id="refresh" class="refresh">⟳ Refresh now</button>
    <a class="nav-btn active" href="/">Portfolio</a>
    <a class="nav-btn" href="/pools">Pools</a></div>
  <div id="warn" class="warn" style="display:none"></div>
  <div class="cards" id="cards"><div class="spinner"></div><div class="loading-txt">Loading portfolios…</div></div>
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
      srcLinks(w, "top") + "</div>" +
      '<div class="wtime">' + timeAgo(w.checkedAt) + "</div>" +
      '<div class="url">' + esc(w.address) + "</div>" +
      '<div class="err-msg">' + esc(w.error) + "</div></div>";
  }
  var pf = w.portfolio;
  var grouped = groupPositions(w.positions);
  var assetsTotal = w.positions.reduce(function(s,a){ return s + (a.excluded ? 0 : a.value); }, 0) || 1;
  var MIN_SHOW = 10; // позиции < $10 (пыль) в карточке не показываем (ручные активы показываем всегда)
  var lpCards = grouped.lp.filter(function(g){ return g.total >= MIN_SHOW; }).map(function(g){ return lpCard(g, grouped.fees[g.name] || 0); }).join("");
  var lendCards = grouped.lend.filter(function(l){ return l.total >= MIN_SHOW; }).map(function(l){ return lendingCard(l, w.health); }).join("");
  var rows = grouped.regular.filter(function(a){ return a.value >= MIN_SHOW || a.manualId; }).slice(0, 10).map(function(a){
    var pct = a.excluded ? 0 : a.value / assetsTotal * 100;
    var icon = a.icon
      ? '<img class="ic" src="' + esc(a.icon) + '" alt="" onerror="this.remove()"/>'
      : '<span class="ic ph-ic">' + esc(a.symbol.slice(0,1)) + "</span>";
    var sub = [chainName(a.chain), TYPE_NAMES[a.type] || a.type, a.protocol].filter(Boolean).join(" · ");
    return '<div class="arow' + (a.excluded ? " excluded" : "") + '">' + icon +
      '<div class="aname"><b>' + esc(a.symbol) + "</b><span>" + esc(sub) + "</span></div>" +
      '<div class="abar"><div class="abar-fill" style="width:' + Math.max(pct, 0.4) + '%"></div></div>' +
      '<div class="aval">' + fmt(a.value) + '</div><div class="apct">' + pct.toFixed(1) + "%</div>" +
      (a.manualId ? '<input type="checkbox" class="man-chk" data-mid="' + esc(a.manualId) + '"' + (a.excluded ? "" : " checked") + ' title="Include in portfolio total"/>' : "") +
      (a.manualId ? '<button class="del-asset" data-mid="' + esc(a.manualId) + '" title="Delete asset">✕</button>' : "") + "</div>";
  }).join("");
  return '<div class="card"><div class="head"><b>' + esc(w.name) + '</b> <span class="ok">' + (pf.total ? "OK" : "0") + "</span>" +
    srcLinks(w, "top") + "</div>" +
    '<div class="wtime">' + timeAgo(w.checkedAt) + "</div>" +
    '<div class="url">' + esc(w.address) + "</div>" +
    '<div class="total-row"><span class="total">' + fmt(pf.total) + "</span></div>" +
    (w.id === "wallet-c" ? "" : defiRow(w.categories, fmt)) + // Other assets — всё Available, без In pools/Debt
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
    html += '<div class="top-row">' +
      '<div class="card top-card">' +
      '<div id="fullCol"></div>' +
      '<div class="aw-bottom">' +
      portfolioBarHtml(c) + "</div></div>" +
      '<div class="card top-card">' + ratesHtml(MARKETS) + "</div>" +
      "</div>";
  }
  snap.wallets.forEach(function(w, i){ html += walletCard(w, i); });
  document.getElementById("cards").innerHTML = html || '<div class="loading">no data</div>';
}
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
function fngLabelOf(v) {
  if (v == null) return "—";
  if (v < 25) return "Extreme Fear";
  if (v < 45) return "Fear";
  if (v < 55) return "Neutral";
  if (v < 75) return "Greed";
  return "Extreme Greed";
}
// «Update: 18h 23m» — сколько осталось до следующего обновления alternative.me
// (данные Fear & Greed обновляются ежедневно в 00:00 UTC).
function fngUpdateLabel() {
  var now = new Date();
  var ms = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();
  if (ms < 0) ms += 86400000;
  var h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return "Update: " + h + "h " + m + "m";
}
function fngRingHtml(v) {
  var R = 17.5, C = 2 * Math.PI * R, frac = Math.max(0, Math.min(100, v)) / 100;
  var col = fngColor(v);
  return '<div class="mk-fng-ring"><svg viewBox="0 0 40 40" width="40" height="40">' +
    '<circle cx="20" cy="20" r="' + R + '" fill="none" stroke="#e5e7eb" stroke-width="5"/>' +
    '<circle cx="20" cy="20" r="' + R + '" fill="none" stroke="' + col + '" stroke-width="5" stroke-linecap="round" ' +
    'stroke-dasharray="' + (frac * C).toFixed(1) + " " + C.toFixed(1) + '" transform="rotate(-90 20 20)"/>' +
    '</svg><b style="color:' + col + '">' + v + "</b></div>";
}
function fngStat(x) {
  if (x == null) return "—";
  return '<span style="color:' + fngColor(x) + '">' + x + "</span>";
}
// Виджет Fear Index в стиле Dropstab: статус, таймер, кольцо с числом, 24h/7d ago
function fngWidgetHtml(r) {
  var v = r && r.fng != null ? Number(r.fng) : null;
  var head = '<div class="mk-widget"><div class="mk-w-label">Fear Index</div>';
  if (v == null) return head + '<div class="mk-w-na">No data</div></div>';
  var col = fngColor(v);
  var label = r.fngLabel || fngLabelOf(v);
  return head +
    '<div class="mk-w-fng"><div class="mk-fng-l">' +
    '<b style="color:' + col + '">' + esc(label) + "</b>" +
    "<span>" + fngUpdateLabel() + "</span></div>" +
    fngRingHtml(v) + "</div>" +
    '<div class="mk-fng-hist">' +
    "<div><b>" + fngStat(r.fng24h) + "</b><span>24h ago</span></div>" +
    "<div><b>" + fngStat(r.fng7d) + "</b><span>7d ago</span></div>" +
    "</div></div>";
}
// Виджет Total M.Cap в стиле Dropstab: значение, изменение (дорисует mcapWidget), график
function mcapWidgetHtml(r) {
  var has = r && r.totalMcap != null;
  return '<div class="mk-widget"><div class="mk-w-label">Total M.Cap</div>' +
    '<div class="mk-w-val"><b>' + (has ? fmtMcap(r.totalMcap) : "—") + "</b>" +
    '<span class="mk-w-chg" id="mcapChg"></span></div>' +
    '<div class="mk-w-chart" id="mcapChart"></div></div>';
}
// Виджет монеты (BTC/ETH/USDT) в стиле Total M.Cap: курс + 24h change + недельный график
function coinWidgetHtml(id, label, price, fmt) {
  var f = fmt || fmtUSD;
  return '<div class="mk-widget"><div class="mk-w-label">' + label + "</div>" +
    '<div class="mk-w-val"><b>' + (price != null ? f(price) : "—") + "</b>" +
    '<span class="mk-w-chg" id="' + id + 'Chg"></span></div>' +
    '<div class="mk-w-chart" id="' + id + 'Chart"></div></div>';
}
function ratesHtml(r) {
  r = r || {};
  return '<div class="mk-widgets">' +
    mcapWidgetHtml(r) + fngWidgetHtml(r) +
    coinWidgetHtml("btc", "Bitcoin", r.btcUsd) +
    coinWidgetHtml("eth", "Ethereum", r.ethUsd) +
    coinWidgetHtml("usdcbr", "USD по ЦБ РФ", r.usdRub, fmtRUB) +
    coinWidgetHtml("usdt", "USDT по BC", r.usdtRub, fmtRUB) + "</div>";
}
// Общая капитализация в $T/$B
function fmtMcap(v) {
  if (v == null) return "—";
  if (v >= 1e12) return "$" + (v / 1e12).toFixed(2) + "T";
  if (v >= 1e9) return "$" + (v / 1e9).toFixed(1) + "B";
  return "$" + Math.round(v / 1e6) + "M";
}
// Одна высокая полоса: свои средства (синие) → из них в DeFi (светло-синие) → заём (голубые).
// Сумма сегментов = own + borrowed (gross); шкала процентов — от gross.
function portfolioBarHtml(c) {
  if (!c) return "";
  var cat = c.cats || {};
  var borrowed = cat.borrowed || 0;
  var defiNet = Math.max((cat.defi || 0) - borrowed, 0);
  var own = (cat.stable || 0) + (cat.crypto || 0) + defiNet;
  var gross = own + borrowed;
  if (!(gross > 0)) return "";
  var ownOutside = Math.max(own - defiNet, 0);
  var segs = [
    { label: "Own", value: ownOutside, color: "#2563eb" },
    { label: "Own in DeFi", value: defiNet, color: "#60a5fa", dark: true },
    { label: "Borrowed", value: borrowed, color: "#bfdbfe", dark: true },
  ].filter(function (s) { return s.value > 0; });
  var bar = segs.map(function (s) {
    var pct = s.value / gross * 100;
    return '<div class="pb-seg" style="width:' + pct.toFixed(2) + '%;background:' + s.color +
      (s.dark ? ";color:#0b2a5b;text-shadow:none" : "") + '" title="' +
      esc(s.label) + " " + pct.toFixed(1) + "% · " + fmtUSD(s.value) + '">' +
      (pct >= 9 ? fmtUSD(s.value) : "") + "</div>";
  }).join("");
  // Легенда привязана к границам секторов: точка стоит ровно на левой границе
  // своего сектора, процент сразу за названием. У правого края (start > 70%)
  // подпись разворачивается влево, чтобы не вылезать за полосу.
  var acc = 0;
  var leg = segs.map(function (s) {
    var pct = s.value / gross * 100;
    var start = acc;
    acc += pct;
    var name = '<span class="pb-name">' + esc(s.label) + "</span><b>" + pct.toFixed(1) + "%</b>";
    var dot = '<span class="pb-dot" style="background:' + s.color + '"></span>';
    if (start > 70) {
      // якорь по левой границе сектора: точка 9px шириной, поэтому сдвигаем на её ширину
      return '<div class="pb-leg rev" style="right:calc(' + (100 - start).toFixed(2) + '% - 9px)">' + name + dot + "</div>";
    }
    return '<div class="pb-leg" style="left:' + start.toFixed(2) + '%">' + dot + name + "</div>";
  }).join("");
  return '<div class="pb-wrap"><div class="pb-bar">' + bar + "</div>" +
    '<div class="pb-legend">' + leg + "</div>" +
    '<div class="pb-foot"><span>Own funds total <b>' + (own / gross * 100).toFixed(1) + "%</b> · " + fmtUSD(own) + "</span>" +
    "<span>Borrowed <b>" + (borrowed / gross * 100).toFixed(1) + "%</b> · " + fmtUSD(borrowed) + "</span></div></div>";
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
// Галочка «учитывать в итоге» у ручных активов (Other assets)
document.addEventListener("change", function (e) {
  var c = e.target;
  if (!c || !c.classList || !c.classList.contains("man-chk")) return;
  var id = c.getAttribute("data-mid");
  if (!id) return;
  c.disabled = true;
  fetch("/api/manual", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: id, enabled: c.checked }),
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (j.ok) location.reload();
    else { c.checked = !c.checked; c.disabled = false; }
  }).catch(function () { c.checked = !c.checked; c.disabled = false; });
});
// Кнопка Refresh: запускает GH-синк (workflow_dispatch) и ЖДЁТ обновления snapshot
// (синк идёт ~20-25с), опрашивая /api/data до ~75с; потом перезагружает страницу.
(function () {
  var btn = document.getElementById("refresh");
  if (!btn) return;
  btn.addEventListener("click", function () {
    if (btn.disabled) return;
    var prev = (typeof LAST_UPDATED !== "undefined") ? LAST_UPDATED : null;
    btn.disabled = true;
    btn.textContent = "⟳ Refreshing…";
    function restore() { btn.disabled = false; btn.textContent = "⟳ Refresh now"; }
    fetch("/api/refresh").then(function (r) { return r.json(); }).then(function (snap) {
      if (snap && snap.updatedAt && snap.updatedAt !== prev) { location.reload(); return; }
      var tries = 0;
      var iv = setInterval(function () {
        tries++;
        fetch("/api/data?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
          if (s && s.updatedAt && s.updatedAt !== prev) { clearInterval(iv); location.reload(); }
          else if (tries >= 25) { clearInterval(iv); restore(); }
        }).catch(function () { if (tries >= 25) { clearInterval(iv); restore(); } });
      }, 3000);
    }).catch(restore);
  });
})();
`;

// ================= DASHBOARD_JS3 (Full Portfolio в 3-й колонке верхнего блока + поллинг) =================
// Отдельный файл /dash3.js: функции из /dash.js (esc, fmtUSD, timeAgo, combined) и /dash2.js
// уже загружены; здесь же стартует поллинг startDash2().
export const DASHBOARD_JS3 = `

// --- Виджеты BTC/ETH: недельный график + изменение за 24ч (данные /api/charts) ---
function coinSpark(pts, gid) {
  var W = 260, H = 56, P = 4;
  var vals = pts.map(function (p) { return p[1]; });
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  var span = max - min || 1;
  var t0 = pts[0][0], t1 = pts[pts.length - 1][0], tspan = t1 - t0 || 1;
  var x = function (i) { return P + (W - 2 * P) * (pts[i][0] - t0) / tspan; };
  var y = function (v) { return H - P - (H - 2 * P) * (v - min) / span; };
  var line = vals.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); });
  var up = vals[vals.length - 1] >= vals[0];
  var col = up ? "#0e9f6e" : "#dc2626";
  var grad = up ? "#3ddc84" : "#ff7a9c";
  var area = "M" + x(0).toFixed(1) + "," + (H - P) + " L" + line.join(" L") +
    " L" + x(vals.length - 1).toFixed(1) + "," + (H - P) + " Z";
  return '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="52" preserveAspectRatio="none" style="display:block">' +
    '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + grad + '" stop-opacity=".28"/>' +
    '<stop offset="1" stop-color="' + grad + '" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
    '<polyline points="' + line.join(" ") + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>' +
    "</svg>";
}
function coinWidgets() {
  fetch("/api/charts")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (!data) return;
      [["btc", data.btc, "cbg"], ["eth", data.eth, "ceg"], ["usdcbr", data.usdCbr, "ccb"], ["usdt", data.usdt, "cug"]].forEach(function (item) {
        var id = item[0], pts = item[1] || [];
        if (!Array.isArray(pts) || pts.length < 2) return;
        var el = document.getElementById(id + "Chart");
        if (el) el.innerHTML = coinSpark(pts, item[2]);
        var cur = (typeof MARKETS !== "undefined" && MARKETS)
          ? (id === "btc" ? MARKETS.btcUsd : id === "eth" ? MARKETS.ethUsd
            : id === "usdcbr" ? MARKETS.usdRub : MARKETS.usdtRub) : null;
        var last = cur != null ? Number(cur) : pts[pts.length - 1][1];
        var target = pts[pts.length - 1][0] - 86400000;
        var old = pts[0];
        for (var i = 0; i < pts.length; i++) {
          if (Math.abs(pts[i][0] - target) < Math.abs(old[0] - target)) old = pts[i];
        }
        var chg = document.getElementById(id + "Chg");
        if (chg && old[1]) {
          var pct = (last - old[1]) / old[1] * 100;
          var up = pct >= 0;
          chg.className = "mk-w-chg " + (up ? "up" : "down");
          chg.textContent = (up ? "+" : "−") + Math.abs(pct).toFixed(2) + "%";
        }
      });
    })
    .catch(function () {});
}

// --- Виджет Total M.Cap: график капитализации (7 дней) + изменение за 24ч ---
function mcapSpark(pts) {
  var W = 260, H = 66, P = 4;
  var vals = pts.map(function (p) { return p.mcap; });
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  var span = max - min || 1;
  var t0 = pts[0].t, t1 = pts[pts.length - 1].t, tspan = t1 - t0 || 1;
  var x = function (i) { return P + (W - 2 * P) * (pts[i].t - t0) / tspan; };
  var y = function (v) { return H - P - (H - 2 * P) * (v - min) / span; };
  var line = vals.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); });
  var up = vals[vals.length - 1] >= vals[0];
  var col = up ? "#0e9f6e" : "#dc2626";
  var grad = up ? "#3ddc84" : "#ff7a9c";
  var area = "M" + x(0).toFixed(1) + "," + (H - P) + " L" + line.join(" L") +
    " L" + x(vals.length - 1).toFixed(1) + "," + (H - P) + " Z";
  return '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="56" preserveAspectRatio="none" style="display:block">' +
    '<defs><linearGradient id="mcg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + grad + '" stop-opacity=".28"/>' +
    '<stop offset="1" stop-color="' + grad + '" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="' + area + '" fill="url(#mcg)"/>' +
    '<polyline points="' + line.join(" ") + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>' +
    "</svg>";
}
function mcapWidget() {
  var el = document.getElementById("mcapChart");
  if (!el) return;
  fetch("/api/history?days=7")
    .then(function (r) { return r.json(); })
    .then(function (hist) {
      var pts = (hist || []).filter(function (p) { return p && p.mcap != null; });
      if (pts.length < 2) return;
      var last = (typeof MARKETS !== "undefined" && MARKETS && MARKETS.totalMcap) || pts[pts.length - 1].mcap;
      var target = pts[pts.length - 1].t - 86400000;
      var old = pts[0];
      for (var i = 0; i < pts.length; i++) {
        if (Math.abs(pts[i].t - target) < Math.abs(old.t - target)) old = pts[i];
      }
      var chg = document.getElementById("mcapChg");
      if (chg && old.mcap) {
        var pct = (last - old.mcap) / old.mcap * 100;
        var up = pct >= 0;
        chg.className = "mk-w-chg " + (up ? "up" : "down");
        chg.textContent = (up ? "+" : "−") + Math.abs(pct).toFixed(2) + "%";
      }
      el.innerHTML = mcapSpark(pts);
    })
    .catch(function () {});
}

// --- Full Portfolio: общий обзор (стоимость, изменение, график за 30 дней, свои/заёмные) ---
function fpSpark(hist) {
  var W = 520, H = 100, P = 8;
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
  return '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="100%" preserveAspectRatio="none" style="display:block">' +
    '<defs><linearGradient id="fpg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + grad + '" stop-opacity=".32"/>' +
    '<stop offset="1" stop-color="' + grad + '" stop-opacity="0"/></linearGradient></defs>' +
    '<line x1="' + P + '" y1="' + y(max).toFixed(1) + '" x2="' + (W - P) + '" y2="' + y(max).toFixed(1) + '" stroke="#eef1f6" stroke-dasharray="3 4"/>' +
    '<line x1="' + P + '" y1="' + y(min).toFixed(1) + '" x2="' + (W - P) + '" y2="' + y(min).toFixed(1) + '" stroke="#eef1f6" stroke-dasharray="3 4"/>' +
    '<path d="' + base + '" fill="url(#fpg)"/>' +
    '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
    '<circle cx="' + x(vals.length - 1).toFixed(1) + '" cy="' + y(vals[vals.length - 1]).toFixed(1) + '" r="3" fill="' + col + '"/>' +
    "</svg>";
}
function fpHtml() {
  var box = document.getElementById("fullCol");
  if (!box) return;
  Promise.all([
    fetch("/api/history?days=365").then(function (r) { return r.json(); }),
    fetch("/api/data").then(function (r) { return r.json(); }).catch(function () { return null; }),
  ]).then(function (arr) {
    var hist = (arr[0] || []).filter(function (p) { return p && p.total != null; });
    var snap = arr[1];
    var comb = snap && snap.wallets && snap.wallets.length ? combined(snap) : null;
    var html = '';
    if (hist.length < 2) {
      html += '<div class="fp-empty">Not enough history yet — points are collected every ~15 min.</div>';
    } else {
      var first = hist[0].total, last = hist[hist.length - 1].total;
      var shown = comb && comb.total ? comb.total : last;
      var diff = last - first, pct = first ? diff / first * 100 : 0;
      var up = diff >= 0;
      var spanDays = Math.max(1, Math.round((hist[hist.length - 1].t - hist[0].t) / 86400000));
      var spanLbl = spanDays >= 330 ? "1 year" : spanDays + " day" + (spanDays === 1 ? "" : "s");
      html += '<div class="fp-head"><div class="total-row"><span class="total">' + fmtUSD(shown) + "</span> " +
        '<span class="chg ' + (up ? "up" : "down") + '">' + (up ? "▲ +" : "▼ −") + Math.abs(pct).toFixed(2) + "%</span></div>" +
        '<div class="fp-sub">' + (up ? "+" : "−") + fmtUSD(Math.abs(diff)) + " over " + spanLbl +
        " · " + fmtUSD(first) + " → " + fmtUSD(last) + "</div></div>" +
        '<div class="fp-chart">' + fpSpark(hist) + "</div>";
    }
    box.innerHTML = html;
  }).catch(function () {});
}

// Контейнеры (#fullCol в верхнем блоке, карточка Other assets) создаёт render()
// из /dash.js ПОСЛЕ fetch /api/data — поэтому ждём их появления поллингом (раз в 300мс).
function startDash2() {
  var n = 0, fpDone = false, manDone = false;
  var iv = setInterval(function () {
    n++;
    if (!fpDone && document.getElementById("fullCol")) { fpHtml(); mcapWidget(); coinWidgets(); fpDone = true; }
    if (!manDone && document.querySelector("#cards .card")) { manualHtml(); manDone = true; }
    if ((fpDone && manDone) || n > 30) clearInterval(iv);
  }, 300);
}
startDash2();
`;
