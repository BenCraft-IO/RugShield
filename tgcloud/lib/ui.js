import { fmtUsd, fmtPrice, pnl } from './paper.js';
export const mainKeyboard={inline_keyboard:[
 [{text:'📊 Trading',callback_data:'trading'},{text:'📋 Open Orders',callback_data:'orders'}],
 [{text:'🔄 Refresh',callback_data:'refresh'},{text:'🔔 Alerts',callback_data:'alerts'}],
 [{text:'🛑 Kill',callback_data:'kill'},{text:'❓ Help',callback_data:'help'}]]};
export const tokenKeyboard={inline_keyboard:[
 [{text:'🟢 Paper Buy $10',callback_data:'buy:10'},{text:'🟢 Paper Buy $50',callback_data:'buy:50'}],
 [{text:'🔴 Paper Sell 50%',callback_data:'sell:50'},{text:'🔴 Paper Sell 100%',callback_data:'sell:100'}],
 [{text:'🔔 Alert +20%',callback_data:'alert:20'},{text:'🔄 Refresh',callback_data:'refresh'}],
 [{text:'📊 Trading',callback_data:'trading'},{text:'📋 Open Orders',callback_data:'orders'}]]};
export function dashboardText(p){ const lines=[`🛡️ RugShield — PAPER MODE`,`Cash: ${fmtUsd(p.user.cash)}  Kill: ${p.user.killed?'ON 🛑':'off'}`,
 `Positions: ${p.positions.length}  Open orders: ${p.openOrders.length}  Alerts: ${p.alerts.length}`,'',
 'Paste a token contract address to scan. No real money, no keys, no signing.'];
 return lines.join('\n'); }
export function scanText(s){ return [`🛡️ ${s.symbol} (${s.chain}) — ${s.verdict} ${s.score}/100`,
 `Price: ${fmtPrice(s.priceUsd)}  Liquidity: ${fmtUsd(s.liquidityUsd)}`,`Volume 24h: ${fmtUsd(s.volume24h)}  FDV: ${fmtUsd(s.fdv)}`,
 `DEX: ${s.dex}  Pair age: ${s.ageHours.toFixed(1)}h`, s.warnings.length?'⚠️ '+s.warnings.join('; '):'No basic warnings',
 s.address,'Paper only. Not financial advice.'].join('\n'); }
export function tradingText(p){ if(!p.positions.length) return '📊 Trading\nNo paper positions. Paste a token address to scan.';
 return '📊 Trading (paper)\n'+p.positions.map(x=>{const last=p.user.lastAddress===x.address?p.user.lastPrice:x.avgPrice;const r=pnl(x,last);
  return `${x.symbol} ${x.chain}: qty ${x.qty.toPrecision(6)} avg ${fmtPrice(x.avgPrice)} value ${fmtUsd(r.value)} PnL ${fmtUsd(r.pnl)} (${r.pnlPct.toFixed(1)}%)`;}).join('\n'); }
export function ordersText(p){ if(!p.openOrders.length) return '📋 Open Orders\nNone. Use /limit buy <price> <usd> or /limit sell <price> <pct> after scanning.';
 return '📋 Open Orders (paper)\n'+p.openOrders.map(o=>`#${o.id} ${o.side} ${o.symbol} @ ${fmtPrice(o.targetPrice)} ${o.side==='buy'?fmtUsd(o.amountUsd):o.pct+'%'}`).join('\n'); }
export function alertsText(p){ if(!p.alerts.length) return '🔔 Alerts\nNone. Use /alert <pct> after scanning, e.g. /alert 20 or /alert -15.';
 return '🔔 Alerts\n'+p.alerts.map(a=>`#${a.id} ${a.symbol} ${a.direction} ${fmtPrice(a.targetPrice)}`).join('\n'); }
export const HELP=`🛡️ RugShield PAPER mode
/start /dashboard — dashboard
Paste contract address — scan (Solana/BSC/Ethereum/Base/TON)
/buy <usd>  /sell <pct>
/trading  /orders  /alerts  /refresh
/limit buy <price> <usd>
/limit sell <price> <pct>
/alert <pct>  e.g. /alert 20
/kill — stop paper trading + cancel open orders
/unkill — resume
Never send seed phrase or private key here.`;
