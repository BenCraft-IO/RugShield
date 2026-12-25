// Pure paper-trading logic. No SDK, no keys, no signing. Testable with node.
export const START_CASH = 10000;
export const FEE_PCT = 0.01;
export const CHAINS = ['solana','bsc','ethereum','base','ton'];
export function isTokenAddress(s=''){ s=String(s).trim();
  return /^0x[a-fA-F0-9]{40}$/.test(s) || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) || /^[EU]Q[A-Za-z0-9_-]{46}$/.test(s); }
export function pickPair(pairs=[]){ const ok=pairs.filter(p=>CHAINS.includes(p.chainId)&&Number(p.priceUsd)>0);
  return ok.sort((a,b)=>(b.liquidity?.usd||0)-(a.liquidity?.usd||0))[0]||null; }
export function scanFromPair(p){ if(!p) return null; const liq=p.liquidity?.usd||0, vol=p.volume?.h24||0, fdv=p.fdv||0;
  const ageH=p.pairCreatedAt?Math.max(0,(Date.now()-p.pairCreatedAt)/36e5):0; let score=0; const warnings=[];
  if(liq>=100000)score+=35; else if(liq>=25000)score+=25; else if(liq>=5000)score+=12; else warnings.push('Very low liquidity');
  if(vol>=100000)score+=25; else if(vol>=10000)score+=15; else if(vol>=1000)score+=7; else warnings.push('Low 24h volume');
  if(ageH>=168)score+=20; else if(ageH>=24)score+=12; else if(ageH>=1)score+=5; else warnings.push('Pair under 1h old');
  if(fdv&&liq&&fdv/liq<20)score+=20; else if(fdv&&liq&&fdv/liq<100)score+=10; else warnings.push('FDV far above liquidity');
  return {chain:p.chainId,address:p.baseToken.address,symbol:p.baseToken.symbol||'?',name:p.baseToken.name||'',
    priceUsd:Number(p.priceUsd),liquidityUsd:liq,volume24h:vol,fdv,ageHours:ageH,dex:p.dexId||'',pairAddress:p.pairAddress||'',
    score,warnings,verdict:score>=65?'PAPER OK':score>=40?'RISKY':'AVOID'}; }
export function buyFill(cash,amountUsd,price,liquidityUsd=0){ amountUsd=Number(amountUsd); price=Number(price);
  if(!(amountUsd>0)||!(price>0)) throw new Error('Invalid amount or price');
  if(amountUsd>cash) throw new Error('Insufficient paper cash');
  const impact=liquidityUsd>0?Math.min(0.25,amountUsd/(liquidityUsd*2)):0.05;
  const fee=amountUsd*FEE_PCT, qty=(amountUsd-fee)/(price*(1+impact));
  return {qty,fee,impact,execPrice:price*(1+impact),cashAfter:cash-amountUsd}; }
export function sellFill(qtyHeld,pct,price,liquidityUsd=0){ pct=Number(pct); price=Number(price);
  if(!(qtyHeld>0)||!(pct>0&&pct<=100)||!(price>0)) throw new Error('Invalid sell');
  const qty=qtyHeld*pct/100, impact=liquidityUsd>0?Math.min(0.25,(qty*price)/(liquidityUsd*2)):0.05;
  const gross=qty*price*(1-impact), fee=gross*FEE_PCT;
  return {qty,fee,impact,execPrice:price*(1-impact),proceeds:gross-fee,qtyAfter:qtyHeld-qty}; }
export function pnl(pos,price){ const value=pos.qty*price, cost=pos.qty*pos.avgPrice;
  return {value,cost,pnl:value-cost,pnlPct:cost?((value-cost)/cost)*100:0}; }
export const fmtUsd=n=>'$'+Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
export const fmtPrice=n=>{n=Number(n||0);return n>=1?'$'+n.toFixed(4):'$'+n.toPrecision(4);};
