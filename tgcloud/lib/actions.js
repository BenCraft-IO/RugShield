import { portfolio, paperBuy, paperSell, addLimit, addAlert, kill, refresh, setLastScan, ensureUser } from './service.js';
import { scanToken } from './dex.js';
import { isTokenAddress, fmtUsd } from './paper.js';
import * as ui from './ui.js';
// Returns {text, keyboard} for a command/callback. Shared by handlers.
export async function act(tgId, raw, notify){
  const text=String(raw||'').trim(); const [cmd,a,b,c]=text.split(/\s+/);
  try{
    if(['/start','/dashboard','dashboard'].includes(cmd)) return {text:ui.dashboardText(await portfolio(tgId)),keyboard:ui.mainKeyboard};
    if(['/help','help'].includes(cmd)) return {text:ui.HELP,keyboard:ui.mainKeyboard};
    if(['/trading','trading'].includes(cmd)) return {text:ui.tradingText(await portfolio(tgId)),keyboard:ui.mainKeyboard};
    if(['/orders','orders'].includes(cmd)) return {text:ui.ordersText(await portfolio(tgId)),keyboard:ui.mainKeyboard};
    if(['/alerts','alerts'].includes(cmd)) return {text:ui.alertsText(await portfolio(tgId)),keyboard:ui.mainKeyboard};
    if(['/refresh','refresh'].includes(cmd)){ const r=await refresh(tgId,notify);
      const ev=r.events.filter(e=>e.msg).map(e=>e.msg).join('\n');
      return {text:(ev?ev+'\n':'')+ui.dashboardText(r.portfolio),keyboard:ui.mainKeyboard}; }
    if(['/kill','kill'].includes(cmd)){ const n=await kill(tgId,true);
      return {text:`🛑 Kill switch ON. Cancelled ${n} open paper order(s). /unkill to resume.`,keyboard:ui.mainKeyboard}; }
    if(cmd==='/unkill'){ await kill(tgId,false); return {text:'✅ Paper trading resumed.',keyboard:ui.mainKeyboard}; }
    if(cmd==='/buy'||cmd.startsWith('buy:')){ const amt=cmd.startsWith('buy:')?cmd.slice(4):a;
      const r=await paperBuy(tgId,Number(amt));
      return {text:`🟢 Paper bought ${r.scan.symbol} for ${fmtUsd(amt)} (fee ${fmtUsd(r.fill.fee)}). Cash ${fmtUsd(r.cash)}`,keyboard:ui.tokenKeyboard}; }
    if(cmd==='/sell'||cmd.startsWith('sell:')){ const pct=cmd.startsWith('sell:')?cmd.slice(5):a;
      const r=await paperSell(tgId,Number(pct));
      return {text:`🔴 Paper sold ${pct}% ${r.scan.symbol}, proceeds ${fmtUsd(r.fill.proceeds)}. Cash ${fmtUsd(r.cash)}`,keyboard:ui.tokenKeyboard}; }
    if(cmd==='/limit'){ if(!['buy','sell'].includes(a)) throw new Error('Use /limit buy <price> <usd> or /limit sell <price> <pct>');
      const s=await addLimit(tgId,a,Number(b),Number(c));
      return {text:`📋 Paper limit ${a} ${s.symbol} @ ${b} saved. Refresh/task fills it if crossed.`,keyboard:ui.mainKeyboard}; }
    if(cmd==='/alert'||cmd.startsWith('alert:')){ const pct=cmd.startsWith('alert:')?cmd.slice(6):a;
      const r=await addAlert(tgId,Number(pct));
      return {text:`🔔 Alert set: ${r.scan.symbol} ${pct}% → ${r.target}`,keyboard:ui.tokenKeyboard}; }
    if(isTokenAddress(text)){ await ensureUser(tgId); const s=await scanToken(text); await setLastScan(tgId,s);
      return {text:ui.scanText(s),keyboard:ui.tokenKeyboard}; }
    return {text:'Paste a token contract address, or /help',keyboard:ui.mainKeyboard};
  }catch(e){ return {text:'⚠️ '+(e.message||e),keyboard:ui.mainKeyboard}; }
}
