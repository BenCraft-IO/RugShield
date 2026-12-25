// RugShield web — pure logic. No keys, no signing, paper only. Node-testable.
export const CHAINS = ['solana','bsc','ethereum','base','ton'];
export const CHAIN_LABEL = {solana:'Solana',bsc:'BNB Chain',ethereum:'Ethereum',base:'Base',ton:'TON'};
export const START_CASH = 10000;
export const PAPER_FEE_BPS = 50; // simulated 0.50% platform fee, disclosed in UI
export const SOL_MINT = 'So11111111111111111111111111111111111111112';

export const isEvmAddress = s => /^0x[a-fA-F0-9]{40}$/.test(String(s||'').trim());
export const isSolAddress = s => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(s||'').trim());
export const isTonAddress = s => /^[EU]Q[A-Za-z0-9_-]{46}$/.test(String(s||'').trim()) || /^-?\d+:[a-fA-F0-9]{64}$/.test(String(s||'').trim());
export const isTokenAddress = s => isEvmAddress(s)||isSolAddress(s)||isTonAddress(s);
export function guessChains(addr){ if(isEvmAddress(addr)) return ['bsc','ethereum','base'];
  if(isTonAddress(addr)) return ['ton']; if(isSolAddress(addr)) return ['solana']; return []; }

export const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export function fmtUsd(n){ n=num(n); const a=Math.abs(n);
  if(a>=1e9) return '$'+(n/1e9).toFixed(2)+'B'; if(a>=1e6) return '$'+(n/1e6).toFixed(2)+'M';
  if(a>=1e3) return '$'+(n/1e3).toFixed(1)+'K';
  return '$'+n.toLocaleString('en-US',{maximumFractionDigits:2}); }
export function fmtPrice(n){ n=num(n); if(!n) return '$0';
  return n>=1 ? '$'+n.toFixed(4) : '$'+n.toPrecision(4); }
export function fmtAge(ms, now=Date.now()){ if(!ms) return '—';
  const m=Math.max(0,(now-ms)/60000);
  if(m<60) return Math.floor(m)+'m'; if(m<1440) return (m/60).toFixed(1)+'h';
  return (m/1440).toFixed(1)+'d'; }
export const fmtPct = n => (num(n)>=0?'+':'')+num(n).toFixed(1)+'%';
export const shortAddr = a => { a=String(a||''); return a.length>14 ? a.slice(0,6)+'…'+a.slice(-4) : a; };
export const tokenKey = (chain,address) => chain+':'+String(address).toLowerCase();

export function normalizePair(p){
  if(!p || !CHAINS.includes(p.chainId) || !(num(p.priceUsd)>0) || !p.baseToken?.address) return null;
  const info = p.info||{};
  return {
    chain:p.chainId, dex:p.dexId||'', pairAddress:p.pairAddress||'',
    address:p.baseToken.address, symbol:p.baseToken.symbol||'?', name:p.baseToken.name||'',
    quoteSymbol:p.quoteToken?.symbol||'', priceUsd:num(p.priceUsd), priceNative:num(p.priceNative),
    liquidityUsd:num(p.liquidity?.usd), volume24h:num(p.volume?.h24), volume1h:num(p.volume?.h1),
    mcap:num(p.marketCap)||num(p.fdv), fdv:num(p.fdv),
    change5m:num(p.priceChange?.m5), change1h:num(p.priceChange?.h1),
    change6h:num(p.priceChange?.h6), change24h:num(p.priceChange?.h24),
    txns24h:num(p.txns?.h24?.buys)+num(p.txns?.h24?.sells),
    buys24h:num(p.txns?.h24?.buys), sells24h:num(p.txns?.h24?.sells),
    pairCreatedAt:num(p.pairCreatedAt)||null,
    imageUrl:info.imageUrl||'', websites:(info.websites||[]).map(w=>w.url).filter(Boolean),
    socials:(info.socials||[]).filter(s=>s&&s.url).map(s=>({type:s.type||'link',url:s.url})),
    url:p.url||'',
  };
}
export function bestPairPerToken(pairs){
  const by=new Map();
  for(const raw of pairs||[]){ const t=normalizePair(raw); if(!t) continue;
    const k=tokenKey(t.chain,t.address), cur=by.get(k);
    if(!cur || t.liquidityUsd>cur.liquidityUsd) by.set(k,t); }
  return [...by.values()];
}
export function rugScore(t, now=Date.now()){
  if(!t) return {score:0,verdict:'AVOID',warnings:['No data'],checks:[]};
  let score=0; const warnings=[], checks=[];
  const add=(ok,pts,label,warn)=>{ if(ok){score+=pts;checks.push({label,ok:true,pts});}
    else {checks.push({label,ok:false,pts:0}); if(warn)warnings.push(warn);} };
  add(t.liquidityUsd>=100000,30,'Liquidity ≥ $100K', t.liquidityUsd<5000?'Very low liquidity (<$5K)':'Low liquidity');
  if(t.liquidityUsd>=25000&&t.liquidityUsd<100000) score+=15;
  else if(t.liquidityUsd>=5000&&t.liquidityUsd<25000) score+=7;
  add(t.volume24h>=50000,20,'24h volume ≥ $50K', t.volume24h<1000?'Very low 24h volume':null);
  if(t.volume24h>=10000&&t.volume24h<50000) score+=10;
  const ageH=t.pairCreatedAt?Math.max(0,(now-t.pairCreatedAt)/36e5):0;
  add(ageH>=168,20,'Pair older than 7 days', ageH<1?'Pair under 1h old':ageH<24?'Pair under 24h old':null);
  if(ageH>=24&&ageH<168) score+=10; else if(ageH>=1&&ageH<24) score+=4;
  const ratio=(t.fdv&&t.liquidityUsd)?t.fdv/t.liquidityUsd:Infinity;
  add(ratio<20,20,'FDV/liquidity < 20×', ratio>=100?'FDV far above liquidity (exit risk)':null);
  if(ratio>=20&&ratio<100) score+=10;
  add((t.socials?.length||0)>0||(t.websites?.length||0)>0,10,'Socials/website present','No socials found');
  score=Math.min(100,score);
  return {score, verdict:score>=65?'PAPER OK':score>=40?'RISKY':'AVOID', warnings, checks, ageHours:ageH};
}
export function sortTokens(list, mode='trending'){
  const arr=[...(list||[])];
  if(mode==='new') return arr.sort((a,b)=>(b.pairCreatedAt||0)-(a.pairCreatedAt||0));
  if(mode==='gainers') return arr.sort((a,b)=>b.change24h-a.change24h);
  if(mode==='liquidity') return arr.sort((a,b)=>b.liquidityUsd-a.liquidityUsd);
  // trending: volume weighted, penalise dust liquidity
  const s=t=>Math.log10(1+t.volume24h)*2+Math.log10(1+t.txns24h)+Math.log10(1+t.liquidityUsd);
  return arr.sort((a,b)=>s(b)-s(a));
}
export const filterChain=(list,chain)=>!chain||chain==='all'?[...(list||[])]: (list||[]).filter(t=>t.chain===chain);

// ---- fees / revenue ----
export function feeFor(amountUsd, feeBps){ amountUsd=num(amountUsd); feeBps=num(feeBps);
  if(amountUsd<0||feeBps<0||feeBps>1000) throw new Error('Invalid fee inputs (bps 0–1000)');
  return amountUsd*feeBps/10000; }
export function feeProjection({dailyVolumeUsd=0,feeBps=50,days=30,referralSharePct=0}={}){
  const gross=feeFor(dailyVolumeUsd,feeBps)*num(days);
  const referral=gross*Math.min(100,Math.max(0,num(referralSharePct)))/100;
  return {gross, referral, net:gross-referral, daily:feeFor(dailyVolumeUsd,feeBps)};
}
export function jupiterQuoteUrl({outputMint,amountLamports,slippageBps=100,platformFeeBps=0,inputMint=SOL_MINT}={}){
  if(!isSolAddress(outputMint)) throw new Error('Invalid Solana output mint');
  const amt=Math.floor(num(amountLamports));
  if(!(amt>0)) throw new Error('Amount must be positive lamports');
  const u=new URL('https://quote-api.jup.ag/v6/quote');
  u.searchParams.set('inputMint',inputMint); u.searchParams.set('outputMint',outputMint);
  u.searchParams.set('amount',String(amt)); u.searchParams.set('slippageBps',String(Math.floor(num(slippageBps))));
  if(num(platformFeeBps)>0) u.searchParams.set('platformFeeBps',String(Math.floor(num(platformFeeBps))));
  return u.toString();
}

// ---- paper portfolio (pure state transitions) ----
export function emptyState(){ return {cash:START_CASH,positions:{},orders:[],alerts:[],watchlist:[],trades:[],feesPaid:0}; }
function impactFor(amountUsd,liquidityUsd){ return liquidityUsd>0?Math.min(0.25,amountUsd/(liquidityUsd*2)):0.05; }
export function paperBuy(state,t,amountUsd,feeBps=PAPER_FEE_BPS,now=Date.now()){
  amountUsd=num(amountUsd);
  if(!t||!(t.priceUsd>0)) throw new Error('No live price for token');
  if(!(amountUsd>0)) throw new Error('Enter an amount');
  if(amountUsd>state.cash) throw new Error('Insufficient paper cash');
  const fee=feeFor(amountUsd,feeBps), impact=impactFor(amountUsd,t.liquidityUsd);
  const execPrice=t.priceUsd*(1+impact), qty=(amountUsd-fee)/execPrice;
  const k=tokenKey(t.chain,t.address), pos=state.positions[k]||{chain:t.chain,address:t.address,symbol:t.symbol,name:t.name,qty:0,avgPrice:0,costUsd:0};
  pos.costUsd+=amountUsd; pos.qty+=qty; pos.avgPrice=pos.qty?(pos.costUsd/pos.qty):execPrice;
  pos.symbol=t.symbol; pos.name=t.name;
  state.positions[k]=pos; state.cash-=amountUsd; state.feesPaid=(state.feesPaid||0)+fee;
  const trade={id:'t'+now+Math.random().toString(36).slice(2,7),side:'buy',chain:t.chain,address:t.address,symbol:t.symbol,amountUsd,qty,price:execPrice,fee,impact,ts:now,paper:true};
  state.trades.unshift(trade); return trade;
}
export function paperSell(state,t,pct,feeBps=PAPER_FEE_BPS,now=Date.now()){
  pct=num(pct); const k=tokenKey(t.chain,t.address), pos=state.positions[k];
  if(!pos||!(pos.qty>0)) throw new Error('No paper position in this token');
  if(!(pct>0&&pct<=100)) throw new Error('Sell % must be 1–100');
  if(!(t.priceUsd>0)) throw new Error('No live price for token');
  const qty=pos.qty*pct/100, impact=impactFor(qty*t.priceUsd,t.liquidityUsd);
  const execPrice=t.priceUsd*(1-impact), gross=qty*execPrice, fee=feeFor(gross,feeBps), proceeds=gross-fee;
  const costOut=pos.costUsd*pct/100;
  pos.qty-=qty; pos.costUsd-=costOut;
  if(pos.qty<=1e-12) delete state.positions[k]; else pos.avgPrice=pos.costUsd/pos.qty;
  state.cash+=proceeds; state.feesPaid=(state.feesPaid||0)+fee;
  const trade={id:'t'+now+Math.random().toString(36).slice(2,7),side:'sell',chain:t.chain,address:t.address,symbol:t.symbol,amountUsd:proceeds,qty,price:execPrice,fee,impact,pnl:proceeds-costOut,ts:now,paper:true};
  state.trades.unshift(trade); return trade;
}
export function positionPnl(pos,price){ const value=pos.qty*num(price);
  return {value,cost:pos.costUsd,pnl:value-pos.costUsd,pnlPct:pos.costUsd?((value-pos.costUsd)/pos.costUsd)*100:0}; }
// orders: {type:'limit-buy'|'limit-sell'|'tp'|'sl', chain,address,symbol,triggerPrice,amountUsd?,pct?,status:'open'}
export function orderTriggered(order,price){
  if(!order||order.status!=='open'||!(num(price)>0)) return false;
  if(order.type==='limit-buy'||order.type==='sl') return price<=order.triggerPrice;
  if(order.type==='limit-sell'||order.type==='tp') return price>=order.triggerPrice;
  return false;
}
export function alertTriggered(alert,price){
  if(!alert||alert.status!=='open'||!(num(price)>0)) return false;
  return alert.direction==='above'?price>=alert.targetPrice:price<=alert.targetPrice;
}
export function toggleWatchlist(state,t){
  const k=tokenKey(t.chain,t.address), i=state.watchlist.findIndex(w=>tokenKey(w.chain,w.address)===k);
  if(i>=0){ state.watchlist.splice(i,1); return false; }
  state.watchlist.unshift({chain:t.chain,address:t.address,symbol:t.symbol,name:t.name}); return true;
}

// ---- premium terminal extensions ----
export const NETWORKS={solana:{name:'Solana',native:'SOL',icon:'◎',explorer:'https://solscan.io'},
 bsc:{name:'BNB Chain',native:'BNB',icon:'◆',explorer:'https://bscscan.com'},
 ethereum:{name:'Ethereum',native:'ETH',icon:'Ξ',explorer:'https://etherscan.io'},
 base:{name:'Base',native:'ETH',icon:'⬢',explorer:'https://basescan.org'},
 ton:{name:'TON',native:'TON',icon:'✈',explorer:'https://tonviewer.com'}};
export function riskCategory(t,now=Date.now()){
  if(!t||!(t.priceUsd>0)) return {category:'Unknown / Insufficient data',confidence:0,score:0,evidence:[],warnings:['No market data']};
  const r=rugScore(t,now);
  const category=r.score>=75?'Low observed risk':r.score>=55?'Caution':r.score>=35?'High risk':'Critical risk';
  const evidence=[
   {label:'Liquidity depth',value:fmtUsd(t.liquidityUsd),source:'DexScreener',verified:true},
   {label:'24h volume',value:fmtUsd(t.volume24h),source:'DexScreener',verified:true},
   {label:'Pair age',value:fmtAge(t.pairCreatedAt,now),source:'DexScreener',verified:true},
   {label:'FDV / liquidity',value:t.liquidityUsd?(t.fdv/t.liquidityUsd).toFixed(1)+'×':'—',source:'Derived',verified:false},
   {label:'Buy/sell txns 24h',value:`${t.buys24h||0}/${t.sells24h||0}`,source:'DexScreener',verified:true},
   {label:'Contract ownership / mint & freeze authority',value:'Unknown — needs chain adapter',source:'Not connected',verified:false},
   {label:'Holder distribution / clusters',value:'Unknown — needs indexer',source:'Not connected',verified:false},
   {label:'Liquidity lock',value:'Unknown — no lock evidence',source:'Not connected',verified:false},
   {label:'Transfer tax / honeypot simulation',value:'Unknown — needs simulation backend',source:'Not connected',verified:false}];
  return {category,score:r.score,confidence:45,warnings:r.warnings,checks:r.checks,evidence,scannedAt:now,
   note:'Market-data signals only. Never a guarantee of safety.'};
}
export function routeComparison(t,amountUsd,feeBps=PAPER_FEE_BPS,slippageBps=100,priorityUsd=0){
  amountUsd=num(amountUsd); if(!t||!(amountUsd>0)) return [];
  const impact=impactFor(amountUsd,t.liquidityUsd);
  const mk=(name,feeMult,impactMult,gas,note)=>{const fee=feeFor(amountUsd,feeBps)*feeMult;
   const imp=impact*impactMult, out=Math.max(0,amountUsd-fee-gas)*(1-imp);
   return {name,expectedOutUsd:out,minReceivedUsd:out*(1-num(slippageBps)/10000),
    feeUsd:fee,gasUsd:gas,priorityUsd:num(priorityUsd),impactPct:imp*100,
    totalCostUsd:amountUsd-out+num(priorityUsd),note};};
  return [mk(t.chain==='solana'?'Jupiter route (preview)':'DEX route (preview)',1,1,0.02,'Best net output'),
   mk('Direct pool (preview)',0.7,1.6,0.01,'Higher impact'),
   mk('Split route (preview)',1.15,0.65,0.04,'Lower impact, more fees')]
   .sort((a,b)=>b.expectedOutUsd-a.expectedOutUsd);
}
export function simulateTrade(t,side,amountUsd,feeBps=PAPER_FEE_BPS,slippageBps=100){
  const routes=routeComparison(t,amountUsd,feeBps,slippageBps); const best=routes[0]||null;
  return {side,paper:true,broadcast:false,routes,best,
   warnings:riskCategory(t).warnings,
   receipt:best?{status:'Paper simulation — not broadcast',expectedOutUsd:best.expectedOutUsd,
    minReceivedUsd:best.minReceivedUsd,feeUsd:best.feeUsd,impactPct:best.impactPct}:null};
}
export const isValidWatchWallet=(chain,addr)=>CHAINS.includes(chain)&&guessChains(addr).includes(chain);

// ---- Jupiter-style swap / bridge / portfolio ----
export const COMMON_TOKENS={
 solana:[{symbol:'SOL',name:'Solana',address:SOL_MINT,decimals:9,chain:'solana'},
  {symbol:'USDC',name:'USD Coin',address:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',decimals:6,chain:'solana'},
  {symbol:'USDT',name:'Tether',address:'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',decimals:6,chain:'solana'}],
 bsc:[{symbol:'BNB',name:'BNB',address:'native',decimals:18,chain:'bsc'},{symbol:'USDT',name:'Tether',address:'0x55d398326f99059fF775485246999027B3197955',decimals:18,chain:'bsc'}],
 ethereum:[{symbol:'ETH',name:'Ethereum',address:'native',decimals:18,chain:'ethereum'},{symbol:'USDC',name:'USD Coin',address:'0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',decimals:6,chain:'ethereum'}],
 base:[{symbol:'ETH',name:'Ethereum',address:'native',decimals:18,chain:'base'},{symbol:'USDC',name:'USD Coin',address:'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',decimals:6,chain:'base'}],
 ton:[{symbol:'TON',name:'Toncoin',address:'native',decimals:9,chain:'ton'},{symbol:'USDT',name:'Tether',address:'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs',decimals:6,chain:'ton'}]};
export function swapPreview({fromToken,toToken,amount,priceUsd=0,feeBps=PAPER_FEE_BPS,slippageBps=100}={}){
 amount=num(amount); if(!fromToken||!toToken) throw new Error('Select both tokens');
 if(fromToken.chain!==toToken.chain) throw new Error('Use Bridge for cross-chain transfers');
 if(tokenKey(fromToken.chain,fromToken.address)===tokenKey(toToken.chain,toToken.address)) throw new Error('Select two different tokens');
 if(!(amount>0)) throw new Error('Enter an amount');
 const amountUsd=priceUsd>0?amount*priceUsd:amount, fee=feeFor(amountUsd,feeBps);
 return {paper:true,broadcast:false,chain:fromToken.chain,from:fromToken.symbol,to:toToken.symbol,amount,amountUsd,feeUsd:fee,
  estimatedOutUsd:Math.max(0,amountUsd-fee),minReceivedUsd:Math.max(0,amountUsd-fee)*(1-num(slippageBps)/10000),
  provider:fromToken.chain==='solana'?'Jupiter quote (Solana)':'Backend quote preview (0x/STON.fi)',
  status:fromToken.chain==='solana'?'Quote only — paper execution':'Preview — backend required for live quote'};
}
export const BRIDGE_STATES=['CREATED','QUOTED','AWAITING_APPROVAL','SOURCE_SUBMITTED','SOURCE_CONFIRMED','DESTINATION_PENDING','COMPLETED','FAILED','REFUND_PENDING','REFUNDED','UNKNOWN_REQUIRES_RECONCILIATION'];
export function bridgePreview({fromChain,toChain,token='USDC',amountUsd=0,feeBps=PAPER_FEE_BPS}={}){
 if(!CHAINS.includes(fromChain)||!CHAINS.includes(toChain)) throw new Error('Select source and destination networks');
 if(fromChain===toChain) throw new Error('Bridge needs two different networks');
 amountUsd=num(amountUsd); if(!(amountUsd>0)) throw new Error('Enter an amount');
 const providerFee=amountUsd*0.0015, platformFee=feeFor(amountUsd,feeBps), gas=fromChain==='ethereum'?4.5:fromChain==='solana'||fromChain==='ton'?0.05:0.35;
 const routes=[{name:'Intent route (preview)',etaMin:3,feeUsd:providerFee+platformFee+gas},
  {name:'Canonical bridge (preview)',etaMin:18,feeUsd:providerFee*0.6+platformFee+gas},
  {name:'Aggregator route (preview)',etaMin:6,feeUsd:providerFee*1.2+platformFee+gas}]
  .map(r=>({...r,estimatedOutUsd:Math.max(0,amountUsd-r.feeUsd),minReceivedUsd:Math.max(0,amountUsd-r.feeUsd)*0.995}))
  .sort((a,b)=>b.estimatedOutUsd-a.estimatedOutUsd);
 return {paper:true,broadcast:false,fromChain,toChain,token,amountUsd,routes,best:routes[0],states:BRIDGE_STATES,
  status:'Preview only — no bridge transaction created',note:'Source confirmation is never shown as completed; destination/refund monitoring required.'};
}
export function portfolioAllocation(positions,priceOf){
 const rows=Object.values(positions||{}).map(p=>{const value=p.qty*num(priceOf(p));return {...p,value,pnl:value-p.costUsd}});
 const total=rows.reduce((a,r)=>a+r.value,0);
 return rows.map(r=>({...r,allocationPct:total?r.value/total*100:0})).sort((a,b)=>b.value-a.value);
}
export function trenchesBuckets(list){
 return {new:sortTokens(list,'new'),trending:sortTokens(list,'trending'),
  soon:sortTokens((list||[]).filter(t=>t.liquidityUsd>=5000&&t.volume24h>=1000),'gainers'),
  migrated:sortTokens((list||[]).filter(t=>t.liquidityUsd>=100000),'liquidity')};
}
