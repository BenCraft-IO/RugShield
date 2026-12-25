import {CHAINS,NETWORKS,bestPairPerToken,sortTokens,filterChain,rugScore,riskCategory,routeComparison,simulateTrade,paperBuy,paperSell,positionPnl,orderTriggered,alertTriggered,toggleWatchlist,emptyState,fmtUsd,fmtPrice,fmtAge,fmtPct,shortAddr,isTokenAddress,guessChains,tokenKey,feeProjection,isValidWatchWallet,num,COMMON_TOKENS,swapPreview,bridgePreview,portfolioAllocation,trenchesBuckets,jupiterQuoteUrl} from './logic.js';
const CFG=window.RUGSHIELD_CONFIG||{platformFeeBps:50,referralSharePct:20};
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS='rugshield.web.v2', OLD='rugshield.web.v1';
let state; try{state=JSON.parse(localStorage.getItem(LS)||localStorage.getItem(OLD))||emptyState()}catch{state=emptyState()}
Object.assign(state,{orders:[],alerts:[],watchlist:[],trades:[],positions:{},...state});
state.intel=state.intel||[]; state.prefs=state.prefs||{priceAlerts:true,walletAlerts:true,smartMoney:true,whale:true,security:true,orders:true,failed:true,network:true};
state.burner=state.burner||null; state.settings=state.settings||{slippageBps:100,priorityUsd:0,preset:100};
state.swap=state.swap||{chain:'solana',fromSym:'SOL',toSym:'USDC',amount:1};state.bridge=state.bridge||{fromChain:'solana',toChain:'base',token:'USDC',amountUsd:500};
const save=()=>localStorage.setItem(LS,JSON.stringify(state));
let view='trade', chain='all', tokens=[], selected=null, loading=true, loadErr='', updatedAt=null, side='buy', adminUnlocked=false;
const NAV=[['overview','◎','Overview'],['trade','⇄','Swap'],['bridge','🌉','Bridge'],['trenches','⚡','Trenches'],['scanner','🛡','Security Scanner'],['intel','◉','Wallet Intelligence'],['burner','🔥','My Burner Wallet'],['portfolio','▦','Portfolio'],['orders','☰','Orders'],['alerts','🔔','Alerts'],['history','↺','History'],['settings','⚙','Settings']];
const DEMO_SMART=[{label:'Demo Smart Wallet A',chain:'solana',addr:'Demo…A111',action:'Accumulating (demo fixture)',pnl:'+$12.4K demo',kind:'Inferred relationship — demo'},
{label:'Demo Whale B',chain:'base',addr:'0xDemo…B222',action:'Large buy (demo fixture)',pnl:'+$48K demo',kind:'Verified fact: none — demo only'},
{label:'Demo Early Buyer C',chain:'bsc',addr:'0xDemo…C333',action:'Early entry (demo fixture)',pnl:'+210% demo',kind:'Inferred — demo'}];
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3200)}
function modal(html){const m=$('#modal');m.innerHTML=`<div class="panel">${html}</div>`;m.classList.remove('hidden');
 m.onclick=e=>{if(e.target===m)closeModal()}; m.querySelector('button,input')?.focus()}
function closeModal(){$('#modal').classList.add('hidden')}
function confirmBox(title,body,okLabel,fn){modal(`<h2>${esc(title)}</h2><p class="muted">${esc(body)}</p>
 <div class="quick"><button class="primary" id="cfOk">${esc(okLabel)}</button><button class="ghost" id="cfNo">Cancel</button></div>`);
 $('#cfNo').onclick=closeModal;$('#cfOk').onclick=()=>{closeModal();fn()}}
const riskBadge=t=>{const r=riskCategory(t);const cls=r.category.startsWith('Low')?'risk-low':r.category==='Caution'?'risk-caution':r.category.startsWith('High')?'risk-high':r.category.startsWith('Critical')?'risk-critical':'risk-unknown';
 return `<span class="badge ${cls}">${esc(r.category)} · ${r.score}</span>`};
const priceOf=p=>tokens.find(t=>tokenKey(t.chain,t.address)===tokenKey(p.chain,p.address))?.priceUsd||p.avgPrice||0;
function portfolioStats(){let value=0,cost=0;for(const p of Object.values(state.positions)){value+=p.qty*priceOf(p);cost+=p.costUsd}
 const realized=state.trades.filter(t=>t.side==='sell').reduce((a,t)=>a+(t.pnl||0),0);
 const today=new Date().toDateString(), daily=state.trades.filter(t=>new Date(t.ts).toDateString()===today&&t.side==='sell').reduce((a,t)=>a+(t.pnl||0),0);
 return {value,cost,unrealized:value-cost,realized,daily,total:state.cash+value}}
async function fetchJson(url){const r=await fetch(url);if(!r.ok)throw new Error('DexScreener HTTP '+r.status);return r.json()}
async function loadTokens(){loading=true;renderStatus();
 try{const [boosts,profiles]=await Promise.allSettled([fetchJson('https://api.dexscreener.com/token-boosts/latest/v1'),fetchJson('https://api.dexscreener.com/token-profiles/latest/v1')]);
  const refs=[];for(const r of[boosts,profiles])if(r.status==='fulfilled'&&Array.isArray(r.value))refs.push(...r.value.slice(0,25));
  const byChain={};refs.forEach(x=>{if(CHAINS.includes(x.chainId)&&x.tokenAddress)(byChain[x.chainId]=byChain[x.chainId]||[]).push(x.tokenAddress)});
  let pairs=[];await Promise.all(Object.entries(byChain).map(async([c,addrs])=>{
   for(let i=0;i<addrs.length;i+=30){const d=await fetchJson(`https://api.dexscreener.com/tokens/v1/${c}/${addrs.slice(i,i+30).join(',')}`);
    pairs.push(...(Array.isArray(d)?d:d.pairs||[]))}}));
  if(!pairs.length){const d=await fetchJson('https://api.dexscreener.com/latest/dex/search?q=SOL');pairs=d.pairs||[]}
  tokens=bestPairPerToken(pairs);updatedAt=new Date();loadErr='';
  if(!selected&&tokens.length)selected=sortTokens(tokens,'trending')[0];
 }catch(e){loadErr=e.message} loading=false;render()}
async function search(q){q=q.trim();if(!q)return toast('Enter a token or contract');
 loading=true;view='trade';render();
 try{let pairs=[];
  if(isTokenAddress(q)){for(const c of guessChains(q)){const d=await fetchJson(`https://api.dexscreener.com/token-pairs/v1/${c}/${q}`);pairs.push(...(Array.isArray(d)?d:d.pairs||[]))}}
  else{const d=await fetchJson('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(q));pairs=d.pairs||[]}
  const found=bestPairPerToken(pairs);if(!found.length)throw new Error('No pairs found for “'+q+'”');
  for(const t of found)if(!tokens.some(x=>tokenKey(x.chain,x.address)===tokenKey(t.chain,t.address)))tokens.unshift(t);
  selected=sortTokens(found,'liquidity')[0];chain=selected.chain;$('#networkSel').value=chain;loadErr='';
 }catch(e){loadErr=e.message;toast(loadErr)} loading=false;render()}
function tokenCard(t){if(!t)return'';return `<button class="token" data-token="${esc(tokenKey(t.chain,t.address))}" aria-label="Open ${esc(t.symbol)}">
 ${t.imageUrl?`<img src="${esc(t.imageUrl)}" alt="" loading="lazy" onerror="this.remove()">`:'<span aria-hidden="true">◆</span>'}
 <span class="grow"><span class="sym">${esc(t.symbol)}</span> <span class="muted small">${esc(NETWORKS[t.chain].name)} · ${fmtAge(t.pairCreatedAt)}</span>
 <span class="sub" style="display:block">${esc(t.name)} · Liq ${fmtUsd(t.liquidityUsd)} · Vol ${fmtUsd(t.volume24h)}</span></span>
 <span class="num" style="text-align:right">${fmtPrice(t.priceUsd)}<br><span class="${t.change24h>=0?'pos':'neg'}">${fmtPct(t.change24h)}</span></span></button>
 <div class="quickbuy"><button class="primary" data-quickbuy="${esc(tokenKey(t.chain,t.address))}">Quick buy $25 paper</button>
 <button class="ghost" data-quicksell="${esc(tokenKey(t.chain,t.address))}">Sell 50%</button>
 <button class="ghost" data-token="${esc(tokenKey(t.chain,t.address))}">Trade</button></div>`}
function bindTokens(root=document){
 root.querySelectorAll('[data-quickbuy]').forEach(b=>b.onclick=()=>{const t=tokens.find(x=>tokenKey(x.chain,x.address)===b.dataset.quickbuy);
  try{const tr=paperBuy(state,t,25,CFG.platformFeeBps);save();toast('Paper quick buy '+t.symbol+' '+fmtUsd(tr.amountUsd));render()}catch(e){toast(e.message)}});
 root.querySelectorAll('[data-quicksell]').forEach(b=>b.onclick=()=>{const t=tokens.find(x=>tokenKey(x.chain,x.address)===b.dataset.quicksell);
  try{const tr=paperSell(state,t,50,CFG.platformFeeBps);save();toast('Paper sell '+t.symbol+' '+fmtUsd(tr.amountUsd));render()}catch(e){toast(e.message)}});
 root.querySelectorAll('[data-token]').forEach(b=>b.onclick=()=>{
 selected=tokens.find(t=>tokenKey(t.chain,t.address)===b.dataset.token)||selected;view='trade';render()})}
function skeleton(){return '<div class="card"><div class="skel"></div><div class="skel"></div><div class="skel"></div><p class="muted">Loading live DexScreener data…</p></div>'}
function empty(msg){return `<div class="card empty">${esc(msg)}</div>`}
function renderStatus(){const p=portfolioStats();
 $('#statusBar').innerHTML=`<span>Mode <b>PAPER</b></span><span>Network <b>${chain==='all'?'All chains':NETWORKS[chain].name}</b> (data only, not wallet-connected)</span>
 <span>Paper total <b>${fmtUsd(p.total)}</b></span><span>Open orders <b>${state.orders.filter(o=>o.status==='open').length}</b></span>
 <span>Data <b>${loadErr?'Error':updatedAt?'DexScreener '+updatedAt.toLocaleTimeString():'Loading…'}</b></span>`}
function renderNav(){const top=[['overview','Overview'],['trade','Swap'],['bridge','Bridge'],['trenches','Trenches'],['portfolio','Portfolio'],['scanner','Scanner'],['intel','Wallet Intel'],['burner','Burner'],['orders','Orders'],['alerts','Alerts'],['history','History'],['settings','Settings']];$('#topNav').innerHTML=top.map(([id,l])=>`<button class="${view===id?'on':''}" data-nav="${id}">${l}</button>`).join('');$('#sideNav').innerHTML=NAV.map(([id,icon,label])=>`<button class="navbtn ${view===id?'on':''}" data-nav="${id}" aria-current="${view===id}"><span aria-hidden="true">${icon}</span>${label}</button>`).join('');
 const main=[NAV[1],NAV[3],NAV[2],NAV[7]];
 $('#bottomNav').innerHTML=main.map(([id,icon,label])=>`<button class="${view===id?'on':''}" data-nav="${id}"><span>${icon}</span>${label.split(' ')[0]}</button>`).join('')+
 `<button id="moreBtn"><span>•••</span>More</button>`;
 document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{view=b.dataset.nav;$('#sheet').classList.add('hidden');render()});
 $('#moreBtn').onclick=()=>{const s=$('#sheet');s.innerHTML=`<div class="panel"><h2>More</h2>${NAV.filter(n=>![NAV[1],NAV[3],NAV[2],NAV[7]].includes(n)).map(([id,icon,label])=>`<button class="navbtn ${view===id?'on':''}" data-nav="${id}">${icon} ${label}</button>`).join('')}
 <button class="ghost" id="sheetClose" style="width:100%;margin-top:10px">Close</button></div>`;s.classList.remove('hidden');
  s.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{view=b.dataset.nav;s.classList.add('hidden');render()});
  $('#sheetClose').onclick=()=>s.classList.add('hidden')}}
function overview(){const p=portfolioStats(),list=filterChain(tokens,chain);
 const col=(title,items)=>`<section class="card"><h3>${title}</h3>${loading?skeleton():items.length?items.slice(0,8).map(tokenCard).join(''):empty('No tokens in this filter yet.')}</section>`;
 return `<h1>Overview</h1><div class="quick" style="margin-bottom:14px">
  <button class="primary" data-go="trade">Buy / Swap</button><button class="ghost" data-go="trade">Sell</button>
  <button class="ghost" data-go="scanner">Scan token</button><button class="ghost" id="refreshBtn">↻ Refresh data</button></div>
 <div class="grid stats">
  ${[['Portfolio value (paper)',fmtUsd(p.total)],['Available paper cash',fmtUsd(state.cash)],['Daily PnL (realized)',fmtUsd(p.daily)],['Overall PnL',fmtUsd(p.realized+p.unrealized)],['Open positions',Object.keys(state.positions).length],['Active orders',state.orders.filter(o=>o.status==='open').length]].map(([k,v])=>`<div class="card stat"><small>${k}</small><b>${v}</b></div>`).join('')}
 </div>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));margin-top:14px">
  <section class="card"><h3>Smart Money <span class="badge demo">DEMO</span></h3>${DEMO_SMART.map(w=>`<div class="kv"><span>${esc(w.label)}<br><small>${esc(w.kind)}</small></span><b>${esc(w.action)}</b></div>`).join('')}</section>
  <section class="card"><h3>Security alerts</h3>${list.filter(t=>riskCategory(t).score<40).slice(0,5).map(t=>`<div class="kv"><span>${esc(t.symbol)} ${esc(NETWORKS[t.chain].name)}</span>${riskBadge(t)}</div>`).join('')||'<p class="muted">No critical observed-risk tokens in current feed.</p>'}</section>
  <section class="card"><h3>Recent paper transactions</h3>${state.trades.slice(0,5).map(t=>`<div class="kv"><span>${t.side.toUpperCase()} ${esc(t.symbol)}</span><b class="num">${fmtUsd(t.amountUsd)}</b></div>`).join('')||'<p class="muted">No paper trades yet.</p>'}</section>
 </div>
 <h2 style="margin-top:20px">Trenches — pump.fun style</h2><div class="grid trenches">
  ${col('✨ New',trenchesBuckets(list).new)}${col('🔥 Trending',trenchesBuckets(list).trending)}${col('🚀 Soon / Migrated',[...trenchesBuckets(list).soon,...trenchesBuckets(list).migrated])}
 </div>`}
function trenchesView(){const list=filterChain(tokens,chain),b=trenchesBuckets(list);
 const col=(title,items)=>`<section class="card"><h3>${title}</h3>${loading?skeleton():items.length?items.slice(0,10).map(tokenCard).join(''):empty('No tokens in this bucket/filter.')}</section>`;
 return `<h1>Trenches <span class="badge paper">PAPER QUICK BUY</span></h1>
 <div class="pills"><button class="on">Pulse</button><button data-go="trenches">New</button><button data-go="trenches">Trending</button><button data-go="trenches">Soon</button><button data-go="trenches">Migrated</button><button data-go="scanner">Scanner</button></div>
 <p class="muted">New launches, trending, soon-to-migrate and migrated — live DexScreener data. Quick buy/sell is paper only.</p>
 <div class="grid trenches">${col('✨ New',b.new)}${col('🔥 Trending',b.trending)}${col('🚀 Soon',b.soon)}</div>
 <div style="margin-top:14px">${col('✅ Migrated / deep liquidity',b.migrated)}</div>`}
function swapCard(){const sw=state.swap,commons=COMMON_TOKENS[sw.chain]||COMMON_TOKENS.solana;
 const extra=selected&&selected.chain===sw.chain?[{symbol:selected.symbol,name:selected.name,address:selected.address,decimals:6,chain:sw.chain,priceUsd:selected.priceUsd}]:[];
 const all=[...commons,...extra.filter(e=>!commons.some(c=>c.symbol===e.symbol))];
 const from=all.find(t=>t.symbol===sw.fromSym)||all[0],to=all.find(t=>t.symbol===sw.toSym)||all[1]||all[0];
 let prev=null,err='';try{prev=swapPreview({fromToken:from,toToken:to,amount:sw.amount,priceUsd:from.priceUsd||(from.symbol==='SOL'?150:1),feeBps:CFG.platformFeeBps,slippageBps:state.settings.slippageBps})}catch(e){err=e.message}
 const pill=(side,t)=>`<button class="token-pill" data-tokenpick="${side}" aria-label="Select ${side} token">${esc(NETWORKS[sw.chain].icon)} ${esc(t.symbol)} ▾</button>`;
 return `<div class="swap-wrap"><div class="tabs" style="justify-content:center">
  <button class="on" data-go="trade">Swap</button><button data-go="bridge">Bridge</button><button data-go="trenches">Trenches</button></div>
 <section class="swap-card" aria-label="Swap">
  <div class="seg" role="tablist" aria-label="Order type">
   <button class="on" data-ordertype="market">Market</button><button data-ordertype="limit">Limit</button><button data-ordertype="dca">DCA</button></div>
  <div class="quick" style="justify-content:space-between"><b>Swap</b><span class="badge paper">PAPER</span>
  <select id="swapChain" aria-label="Swap network">${CHAINS.map(c=>`<option value="${c}" ${sw.chain===c?'selected':''}>${NETWORKS[c].icon} ${NETWORKS[c].name}</option>`).join('')}</select></div>
  <div class="swap-box"><label><span>You're selling</span><span>Balance: paper ${fmtUsd(state.cash)}</span></label>
   <div class="swap-row">${pill('from',from)}<input id="swapAmt" type="number" min="0" step="any" value="${sw.amount}" aria-label="Sell amount"></div>
   <small class="muted num">${prev?fmtUsd(prev.amountUsd):''}</small></div>
  <div class="flip"><button id="swapFlip" aria-label="Flip tokens">⇅</button></div>
  <div class="swap-box"><label><span>You're buying</span><span>${prev?esc(prev.provider):''}</span></label>
   <div class="swap-row">${pill('to',to)}<input id="swapOut" readonly value="${prev?prev.estimatedOutUsd.toFixed(2):''}" aria-label="Estimated receive USD"></div>
   <small class="muted">Est. value USD · min received ${prev?fmtUsd(prev.minReceivedUsd):'—'} · fee ${prev?fmtUsd(prev.feeUsd):'—'} (${(CFG.platformFeeBps/100).toFixed(2)}% disclosed)</small></div>
  ${err?`<div class="warn">${esc(err)}</div>`:''}
  <div class="kv"><span>Route</span><b>${prev?esc(prev.provider):'—'}</b></div>
  <div class="kv"><span>Slippage</span><b>${(state.settings.slippageBps/100).toFixed(2)}%</b></div>
  <div class="kv"><span>Status</span><b>${prev?esc(prev.status):'—'}</b></div>
  <div id="jupQuote"></div>
  <button class="primary big-cta" id="swapExec">Paper swap — no broadcast</button><button class="ghost" id="swapSettings" style="width:100%;margin-top:8px">⚙ Ultra / Manual settings</button>
  ${sw.chain==='solana'?'<button class="ghost" id="jupBtn" style="width:100%;margin-top:8px">Get live Jupiter quote (read-only)</button>':'<p class="muted small">EVM/TON live quote needs backend proxy (0x/STON.fi) — preview only, API keys never in browser.</p>'}
 </section></div>`}
function bridgeView(){const b=state.bridge;let prev=null,err='';
 try{prev=bridgePreview(b)}catch(e){err=e.message}
 const netSel=(id,val)=>`<select id="${id}" aria-label="${id}">${CHAINS.map(c=>`<option value="${c}" ${val===c?'selected':''}>${NETWORKS[c].icon} ${NETWORKS[c].name} (${NETWORKS[c].native})</option>`).join('')}</select>`;
 return `<h1 style="text-align:center">Bridge <span class="badge paper">PREVIEW / PAPER</span></h1>
 <div class="swap-wrap"><section class="swap-card">
  <div class="swap-box"><label><span>From network</span><span>Source</span></label>
   <div class="swap-row">${netSel('bridgeFrom',b.fromChain)}
   <select id="bridgeToken" aria-label="Bridge token">${['USDC','USDT','SOL','ETH','TON'].map(t=>`<option ${b.token===t?'selected':''}>${t}</option>`).join('')}</select></div>
   <div class="swap-row"><input id="bridgeAmt" type="number" min="0" value="${b.amountUsd}" aria-label="Bridge amount USD"><span class="muted">USD value</span></div></div>
  <div class="flip"><button id="bridgeFlip" aria-label="Flip bridge direction">⇅</button></div>
  <div class="swap-box"><label><span>To network</span><span>Destination</span></label>
   <div class="swap-row">${netSel('bridgeTo',b.toChain)}<span class="token-pill">${esc(b.token)}</span></div>
   <small class="muted">Estimated receive ${prev?fmtUsd(prev.best.estimatedOutUsd):'—'} · min ${prev?fmtUsd(prev.best.minReceivedUsd):'—'}</small></div>
  ${err?`<div class="warn">${esc(err)}</div>`:''}
  ${prev?prev.routes.map((r,i)=>`<div class="kv"><span>${i===0?'★ ':''}${esc(r.name)}<br><small>~${r.etaMin} min · fee ${fmtUsd(r.feeUsd)}</small></span><b class="num">${fmtUsd(r.estimatedOutUsd)}</b></div>`).join(''):''}
  <button class="primary big-cta" id="bridgeExec">Preview bridge — no transaction</button>
  <p class="muted small">${prev?esc(prev.note):''}</p>
  <h4>Bridge states</h4><p class="small mono">${prev?prev.states.join(' → '):''}</p>
  <p class="muted small">Live bridge disabled until provider, recovery/refund monitoring and signer audit pass. Never shown complete on source tx alone.</p>
 </section></div>`}
function tradeView(){const t=selected;if(loading)return skeleton();
 if(!t)return empty('Search or paste a contract above to open the trading terminal.');
 const pos=state.positions[tokenKey(t.chain,t.address)], watched=state.watchlist.some(w=>tokenKey(w.chain,w.address)===tokenKey(t.chain,t.address));
 const amt=num(state.settings.preset)||100, sim=simulateTrade(t,side,amt,CFG.platformFeeBps,state.settings.slippageBps);
 return `${swapCard()}<h1>Trade — ${esc(t.symbol)} <span class="badge paper">PAPER</span></h1>
 <div class="trade-layout"><section class="card">
  <div class="quick" style="justify-content:space-between"><div><h2 style="margin:0">${esc(t.symbol)} <span class="muted small">${esc(t.name)}</span></h2>
  <span class="mono small">${esc(NETWORKS[t.chain].icon)} ${esc(NETWORKS[t.chain].name)} · ${esc(shortAddr(t.address))}</span>
  <button class="link" id="copyAddr">Copy</button></div><div>${riskBadge(t)} <button class="ghost" id="watchBtn">${watched?'★ Watching':'☆ Watch'}</button></div></div>
  <div class="grid stats" style="margin:12px 0">${[['Price',fmtPrice(t.priceUsd)],['24h',fmtPct(t.change24h)],['Liquidity',fmtUsd(t.liquidityUsd)],['Volume 24h',fmtUsd(t.volume24h)],['Market cap',fmtUsd(t.mcap)],['Age',fmtAge(t.pairCreatedAt)]].map(([k,v])=>`<div class="stat"><small>${k}</small><b style="font-size:17px">${v}</b></div>`).join('')}</div>
  ${t.pairAddress?`<iframe class="chart" title="${esc(t.symbol)} chart from DexScreener" loading="lazy" src="https://dexscreener.com/${esc(t.chain)}/${esc(t.pairAddress)}?embed=1&theme=dark&trades=0&info=0"></iframe><p class="muted small">Chart source: DexScreener embed.</p>`:empty('No chart pair available.')}
  <div class="quick">${t.websites.map(u=>`<a href="${esc(u)}" target="_blank" rel="noopener">Website ↗</a>`).join('')}
  ${t.socials.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.type)} ↗</a>`).join('')}
  ${t.url?`<a href="${esc(t.url)}" target="_blank" rel="noopener">DexScreener ↗</a>`:''}
  <button class="link" data-go="scanner">Full security scan →</button></div>
 </section>
 <aside class="card"><h3>${side==='buy'?'Buy':'Sell'} ${esc(t.symbol)} — paper</h3>
  <div class="tabs" role="tablist"><button data-side="buy" class="${side==='buy'?'on':''}">Buy</button><button data-side="sell" class="${side==='sell'?'on':''}">Sell</button></div>
  ${pos?`<p class="small">Position: <b class="num">${pos.qty.toPrecision(6)}</b> · value ${fmtUsd(pos.qty*t.priceUsd)} · PnL <span class="${positionPnl(pos,t.priceUsd).pnl>=0?'pos':'neg'}">${fmtUsd(positionPnl(pos,t.priceUsd).pnl)}</span></p>`:'<p class="muted small">No paper position in this token.</p>'}
  <div class="presets">${[25,50,100,250].map(v=>`<button class="ghost" data-preset="${v}">$${v}</button>`).join('')}</div>
  <label class="fld">${side==='buy'?'Amount (USD)':'Sell percent (%)'}<input id="tradeAmt" type="number" min="0" value="${side==='buy'?amt:50}"></label>
  <label class="fld">Slippage (bps)<input id="slip" type="number" min="0" max="5000" value="${state.settings.slippageBps}"></label>
  <label class="fld">Priority fee (USD, preview)<input id="prio" type="number" min="0" step="0.01" value="${state.settings.priorityUsd}"></label>
  <div id="simBox">${simHtml(sim)}</div>
  <button class="primary" id="execBtn" style="width:100%">${side==='buy'?'Paper buy':'Paper sell'} — no broadcast</button>
  <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:10px">
   <button class="ghost" id="orderBtn">Limit / TP / SL</button><button class="ghost" id="alertBtn">Price alert</button></div>
  <p class="muted small">Live execution unavailable: backend + isolated signer + backup verification required. Fee disclosed: ${(CFG.platformFeeBps/100).toFixed(2)}% simulated.</p>
 </aside></div><div class="bottombar"><button class="buy" id="bbBuy">Buy ${esc(t.symbol)}</button><button class="sell" id="bbSell">Sell</button></div>`}
function simHtml(sim){if(!sim.best)return '<p class="muted">Enter amount for route preview.</p>';
 return `<h4>Route comparison (preview, net output)</h4>${sim.routes.map((r,i)=>`<div class="kv"><span>${i===0?'★ ':''}${esc(r.name)}<br><small>${esc(r.note)} · impact ${r.impactPct.toFixed(2)}%</small></span>
 <b class="num">${fmtUsd(r.expectedOutUsd)}<br><small>min ${fmtUsd(r.minReceivedUsd)}</small></b></div>`).join('')}
 <div class="kv"><span>Platform fee</span><b class="num">${fmtUsd(sim.best.feeUsd)}</b></div>
 ${sim.warnings.length?`<div class="warn">⚠ ${sim.warnings.map(esc).join('<br>⚠ ')}</div>`:''}`}
function scannerView(){const t=selected;if(!t)return `<h1>Security Scanner</h1>${empty('Search a token first, then scan it here.')}`;
 const r=riskCategory(t);
 return `<h1>Security Scanner</h1><section class="card"><h2>${esc(t.symbol)} · ${esc(NETWORKS[t.chain].name)}</h2>
 <p>${riskBadge(t)} <span class="badge demo">Confidence ${r.confidence}% — market data only</span></p>
 <p class="muted">Scanned ${new Date(r.scannedAt).toLocaleString()} · ${esc(r.note)}</p>
 ${r.warnings.length?`<div class="warn">⚠ ${r.warnings.map(esc).join('<br>⚠ ')}</div>`:''}
 <div class="tablewrap"><table><thead><tr><th>Check</th><th>Evidence</th><th>Source</th><th>Status</th></tr></thead><tbody>
 ${r.evidence.map(e=>`<tr><td>${esc(e.label)}</td><td class="num">${esc(e.value)}</td><td>${esc(e.source)}</td><td>${e.verified?'Verified data':'Unknown / inferred'}</td></tr>`).join('')}
 </tbody></table></div><div class="quick" style="margin-top:12px"><button class="primary" data-go="trade">Trade (paper)</button>
 <button class="ghost" id="rescanBtn">↻ Re-scan / refresh</button></div></section>`}
function intelView(){return `<h1>Wallet Intelligence</h1>
 <div class="warn">Autonomous discovery, whale/early-buyer and cluster detection need an indexer backend — <b>Preview</b>. Demo rows are labeled fixtures, not on-chain facts.</div>
 <section class="card"><h3>Add wallet to watchlist</h3>
 <div class="quick"><select id="intelChain" aria-label="Wallet chain">${CHAINS.map(c=>`<option value="${c}">${NETWORKS[c].name}</option>`).join('')}</select>
 <input id="intelAddr" placeholder="Public wallet address" style="flex:1;min-width:200px" aria-label="Public wallet address">
 <input id="intelLabel" placeholder="Label" aria-label="Wallet label"><button class="primary" id="intelAdd">Add</button></div>
 <p class="muted small">Public addresses only. Never enter a seed phrase or private key.</p></section>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));margin-top:14px">
 <section class="card"><h3>Smart Money / Whales <span class="badge demo">DEMO</span></h3>
 ${DEMO_SMART.map(w=>`<div class="kv"><span>${esc(w.label)}<br><small>${esc(w.kind)}</small></span><b>${esc(w.pnl)}</b></div>`).join('')}</section>
 <section class="card"><h3>My tracked wallets</h3>
 ${state.intel.length?state.intel.map((w,i)=>`<div class="kv"><span>${esc(w.label||'Wallet')} · ${esc(NETWORKS[w.chain].name)}<br><small class="mono">${esc(shortAddr(w.address))}</small></span>
 <button class="danger" data-intel-del="${i}">Remove</button></div>`).join(''):empty('No tracked wallets yet. Add a public address above.')}
 </section>
 <section class="card"><h3>Relationship view <span class="badge demo">PREVIEW</span></h3>
 <p class="muted">Verified facts and inferred links will be shown separately once the indexer is connected. Coordinated buy/sell detection: Coming Soon.</p></section></div>`}
function burnerView(){const b=state.burner;
 return `<h1>My Burner Wallet</h1>
 <div class="warn">Live wallet creation/import/restore runs only in the isolated, audited recovery interface — <b>Coming Soon</b> here. This page never asks for a recovery phrase or private key.</div>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
 <section class="card"><h3>Create / Import / Restore</h3><p class="muted">Persistent burner wallet linked to your verified Telegram account, backup verification before live trading.</p>
 <div class="quick"><button class="primary" data-soon="Create wallet">Create wallet</button><button class="ghost" data-soon="Import wallet">Import</button><button class="ghost" data-soon="Restore wallet">Restore</button></div></section>
 <section class="card"><h3>Watch-only wallet</h3><p class="muted">Add a public address to preview receive/balance layout. No signing authority.</p>
 <div class="quick"><select id="burnChain">${CHAINS.map(c=>`<option value="${c}">${NETWORKS[c].name}</option>`).join('')}</select>
 <input id="burnAddr" placeholder="Public address" style="flex:1;min-width:180px"><button class="primary" id="burnAdd">Save watch-only</button></div>
 ${b?`<div class="kv"><span>${esc(NETWORKS[b.chain].name)} address</span><b class="mono">${esc(shortAddr(b.address))}</b></div>
 <div class="kv"><span>Balance</span><b>Unknown — RPC backend not connected</b></div>
 <div class="quick"><button class="ghost" id="burnCopy">Copy receive address</button><button class="danger" id="burnRemove">Remove</button></div>`:''}
 </section>
 <section class="card"><h3>Networks</h3>${CHAINS.map(c=>`<div class="kv"><span>${NETWORKS[c].icon} ${NETWORKS[c].name} (${NETWORKS[c].native})</span><b>${b&&b.chain===c?'Watch-only saved':'Not connected'}</b></div>`).join('')}
 <p class="muted small">A network in the selector does not mean connected.</p></section></div>`}
function portfolioView(){const p=portfolioStats(),rows=Object.values(state.positions);
 return `<h1>Portfolio <span class="badge paper">PAPER</span></h1>
 <div class="grid stats">${[['Total',fmtUsd(p.total)],['Cash',fmtUsd(state.cash)],['Holdings',fmtUsd(p.value)],['Unrealized PnL',fmtUsd(p.unrealized)],['Realized PnL',fmtUsd(p.realized)],['Fees paid (sim)',fmtUsd(state.feesPaid||0)]].map(([k,v])=>`<div class="card stat"><small>${k}</small><b>${v}</b></div>`).join('')}</div>
 <section class="card" style="margin-top:14px"><h3>Holdings &amp; allocation</h3>
 ${rows.length?`<div class="allocbar" aria-label="Allocation">${portfolioAllocation(state.positions,priceOf).map(r=>`<span style="width:${r.allocationPct}%" title="${esc(r.symbol)} ${r.allocationPct.toFixed(1)}%"></span>`).join('')}</div>
 <p class="muted small">${portfolioAllocation(state.positions,priceOf).map(r=>esc(r.symbol)+' '+r.allocationPct.toFixed(1)+'%').join(' · ')}</p>`:''}
 ${rows.length?`<div class="tablewrap"><table><thead><tr><th>Token</th><th>Qty</th><th>Avg cost</th><th>Value</th><th>Allocation</th><th>PnL</th><th></th></tr></thead><tbody>
 ${rows.map(pos=>{const price=priceOf(pos),pl=positionPnl(pos,price);return `<tr><td><b>${esc(pos.symbol)}</b><br><small>${esc(NETWORKS[pos.chain].name)}</small></td>
 <td class="num">${pos.qty.toPrecision(6)}</td><td class="num">${fmtPrice(pos.avgPrice)}</td><td class="num">${fmtUsd(pl.value)}</td>
 <td class="num">${p.value?(pl.value/p.value*100).toFixed(1):0}%</td><td class="num ${pl.pnl>=0?'pos':'neg'}">${fmtUsd(pl.pnl)} (${fmtPct(pl.pnlPct)})</td>
 <td><button class="link" data-open-pos="${esc(tokenKey(pos.chain,pos.address))}">Trade</button></td></tr>`}).join('')}</tbody></table></div>`
 :empty('No paper positions yet. Buy from Trade / Swap.')}
 <button class="danger" id="resetPaper">Reset paper account</button></section>`}
function ordersView(){const open=state.orders.filter(o=>o.status==='open'),done=state.orders.filter(o=>o.status!=='open');
 const row=o=>`<tr><td>${esc(o.type)}</td><td><b>${esc(o.symbol)}</b><br><small>${esc(NETWORKS[o.chain]?.name||o.chain)}</small></td>
 <td class="num">${fmtPrice(o.triggerPrice)}</td><td class="num">${o.amountUsd?fmtUsd(o.amountUsd):(o.pct||'')+'%'}</td><td>${esc(o.status)}</td>
 <td>${o.status==='open'?`<button class="danger" data-order-cancel="${esc(o.id)}">Cancel</button>`:''}</td></tr>`;
 return `<h1>Orders <span class="badge paper">PAPER</span></h1>
 <section class="card"><div class="quick"><button class="primary" data-go="trade">New order from Trade</button>
 <button class="ghost" id="checkOrders">↻ Refresh &amp; check triggers</button></div>
 <h3 style="margin-top:14px">Open orders (${open.length})</h3>
 ${open.length?`<div class="tablewrap"><table><thead><tr><th>Type</th><th>Token</th><th>Trigger</th><th>Size</th><th>Status</th><th></th></tr></thead><tbody>${open.map(row).join('')}</tbody></table></div>`:empty('No open paper orders. Limit, TP, SL and DCA-style recurring orders are created from Trade.')}
 <h3>Filled / cancelled / failed</h3>${done.length?`<div class="tablewrap"><table><tbody>${done.map(row).join('')}</tbody></table></div>`:'<p class="muted">None yet.</p>'}
 <p class="muted small">Paper orders persist in this browser and check on refresh. Live orders need backend workers.</p></section>`}
function alertsView(){const prefs=[['priceAlerts','Price alerts'],['walletAlerts','Wallet activity'],['smartMoney','Smart Money accumulation'],['whale','Whale movements'],['security','Token security changes'],['orders','Order execution'],['failed','Failed transactions'],['network','Network interruptions']];
 return `<h1>Alerts</h1><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(290px,1fr))">
 <section class="card"><h3>My price alerts</h3>
 ${state.alerts.length?state.alerts.map(a=>`<div class="kv"><span><b>${esc(a.symbol)}</b> ${esc(a.direction)} ${fmtPrice(a.targetPrice)}<br><small>${esc(a.status)}</small></span>
 ${a.status==='open'?`<button class="danger" data-alert-cancel="${esc(a.id)}">Cancel</button>`:''}</div>`).join(''):empty('No alerts yet. Create one from Trade.')}
 <button class="ghost" id="checkAlerts">↻ Refresh &amp; check</button></section>
 <section class="card"><h3>Notification preferences</h3>
 ${prefs.map(([k,label])=>`<label class="kv" style="cursor:pointer"><span>${label}</span><input type="checkbox" data-pref="${k}" ${state.prefs[k]?'checked':''} aria-label="${label}"></label>`).join('')}
 <p class="muted small">Preferences save locally. Push/Telegram delivery: Coming Soon with backend.</p></section></div>`}
function historyView(){return `<h1>Transaction History</h1><section class="card">
 ${state.trades.length?`<div class="tablewrap"><table><thead><tr><th>Time</th><th>Side</th><th>Token</th><th>Amount</th><th>Price</th><th>Fee</th><th>PnL</th><th>Status</th></tr></thead><tbody>
 ${state.trades.map(t=>`<tr><td>${new Date(t.ts).toLocaleString()}</td><td>${t.side.toUpperCase()}</td><td><b>${esc(t.symbol)}</b><br><small>${esc(NETWORKS[t.chain]?.name||t.chain)}</small></td>
 <td class="num">${fmtUsd(t.amountUsd)}</td><td class="num">${fmtPrice(t.price)}</td><td class="num">${fmtUsd(t.fee)}</td>
 <td class="num">${t.pnl!==undefined?fmtUsd(t.pnl):'—'}</td><td><span class="badge paper">PAPER FILLED</span></td></tr>`).join('')}</tbody></table></div>`
 :empty('No paper transactions yet.')}
 <p class="muted small">No fabricated on-chain transactions are shown. Live receipts appear here after backend execution exists.</p></section>`}
function settingsView(){const proj=feeProjection({dailyVolumeUsd:50000,feeBps:CFG.platformFeeBps,days:30,referralSharePct:CFG.referralSharePct});
 return `<h1>Settings</h1><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(290px,1fr))">
 <section class="card"><h3>Trading defaults</h3>
 <label class="fld">Preset amount (USD)<input id="setPreset" type="number" min="1" value="${state.settings.preset}"></label>
 <label class="fld">Slippage (bps)<input id="setSlip" type="number" min="0" max="5000" value="${state.settings.slippageBps}"></label>
 <label class="fld">Priority fee preview (USD)<input id="setPrio" type="number" min="0" step="0.01" value="${state.settings.priorityUsd}"></label>
 <button class="primary" id="saveSettings">Save settings</button></section>
 <section class="card"><h3>Account &amp; Telegram</h3>
 <p class="muted">Telegram Mini App auth: <b>Preview</b>. initData must be verified server-side; Telegram identity is separate from wallet signing. Session expiry/revocation lives in backend.</p>
 <button class="ghost" id="tgBtn2">Open RugShield bot</button>
 <div class="kv"><span>Mode</span><b>PAPER — live locked</b></div>
 <div class="kv"><span>Backup verification</span><b>Not completed</b></div></section>
 <section class="card"><h3>Administrator <span class="badge demo">PROTECTED DEMO GATE</span></h3>
 ${adminUnlocked?`<p class="muted">Demo admin preview — real admin requires backend auth + role check.</p>
 <div class="kv"><span>Platform fee</span><b>${(CFG.platformFeeBps/100).toFixed(2)}%</b></div>
 <div class="kv"><span>Example $50K/day volume → 30d net</span><b class="num">${fmtUsd(proj.net)}</b></div>
 <div class="kv"><span>Referral share</span><b>${CFG.referralSharePct}% of fee</b></div>
 <div class="kv"><span>Provider health</span><b>${loadErr?'DexScreener error':'DexScreener OK'}</b></div>
 <button class="ghost" id="adminLock">Lock admin preview</button>`
 :`<p class="muted">Fee revenue and system controls are not in the trader dashboard.</p>
 <button class="primary" id="adminUnlock">Unlock admin preview (demo)</button>`}
 </section></div>`}
const VIEWS={overview,trade:tradeView,bridge:bridgeView,trenches:trenchesView,scanner:scannerView,intel:intelView,burner:burnerView,portfolio:portfolioView,orders:ordersView,alerts:alertsView,history:historyView,settings:settingsView};
function render(){renderNav();renderStatus();
 $('#view').innerHTML=(loadErr?`<div class="err" role="alert">Market data error: ${esc(loadErr)} <button class="link" id="retryBtn">Retry</button></div>`:'')+VIEWS[view]();
 bindTokens();bindView()}
function checkTriggers(){let changed=0;
 for(const o of state.orders.filter(x=>x.status==='open')){const t=tokens.find(x=>tokenKey(x.chain,x.address)===tokenKey(o.chain,o.address));
  if(t&&orderTriggered(o,t.priceUsd)){try{if(o.type==='limit-buy')paperBuy(state,t,o.amountUsd||100,CFG.platformFeeBps);
   else paperSell(state,t,o.pct||100,CFG.platformFeeBps);o.status='filled'}catch(e){o.status='failed';o.error=e.message}changed++}}
 for(const a of state.alerts.filter(x=>x.status==='open')){const t=tokens.find(x=>tokenKey(x.chain,x.address)===tokenKey(a.chain,a.address));
  if(t&&alertTriggered(a,t.priceUsd)){a.status='triggered';changed++;if(state.prefs.priceAlerts)toast(`🔔 ${a.symbol} ${a.direction} ${fmtPrice(a.targetPrice)}`)}}
 if(changed){save();toast(changed+' order/alert update(s)')}return changed}
function bindView(){const v=$('#view');
 v.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{view=b.dataset.go;render()});
 v.querySelectorAll('[data-soon]').forEach(b=>b.onclick=()=>modal(`<h2>${esc(b.dataset.soon)} — Coming Soon</h2>
  <p class="muted">This runs only in the isolated, audited recovery interface linked to your verified Telegram account. Never enter a recovery phrase or private key in ordinary web or Telegram chat.</p>
  <button class="primary" onclick="document.querySelector('#modal').classList.add('hidden')">Understood</button>`));
 const refresh=async()=>{await loadTokens();checkTriggers();render()};
 $('#refreshBtn')?.addEventListener('click',refresh);$('#rescanBtn')?.addEventListener('click',refresh);
 $('#retryBtn')?.addEventListener('click',refresh);$('#checkOrders')?.addEventListener('click',refresh);$('#checkAlerts')?.addEventListener('click',refresh);
 $('#copyAddr')?.addEventListener('click',async()=>{await navigator.clipboard?.writeText(selected.address);toast('Contract copied')});
 $('#watchBtn')?.addEventListener('click',()=>{toast(toggleWatchlist(state,selected)?'Added to watchlist':'Removed from watchlist');save();render()});
 v.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>{side=b.dataset.side;render()});
 v.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{state.settings.preset=num(b.dataset.preset);save();render()});
 const updSim=()=>{const amt=num($('#tradeAmt')?.value);state.settings.slippageBps=num($('#slip')?.value);
  state.settings.priorityUsd=num($('#prio')?.value);if(side==='buy'&&amt>0)state.settings.preset=amt;save();
  const box=$('#simBox');if(box&&selected)box.innerHTML=simHtml(simulateTrade(selected,side,side==='buy'?amt:(state.positions[tokenKey(selected.chain,selected.address)]?.qty||0)*selected.priceUsd*amt/100,CFG.platformFeeBps,state.settings.slippageBps))};
 ['tradeAmt','slip','prio'].forEach(id=>$('#'+id)?.addEventListener('input',updSim));
 $('#execBtn')?.addEventListener('click',()=>{const amt=num($('#tradeAmt').value);
  confirmBox('Confirm paper '+(side),'Paper only — nothing is signed or broadcast. Fee '+(CFG.platformFeeBps/100).toFixed(2)+'% simulated.','Execute paper trade',()=>{
   try{const tr=side==='buy'?paperBuy(state,selected,amt,CFG.platformFeeBps):paperSell(state,selected,amt,CFG.platformFeeBps);
    save();toast(`Paper ${tr.side} filled: ${fmtUsd(tr.amountUsd)} · fee ${fmtUsd(tr.fee)}`);render()}
   catch(e){toast(e.message)}})});
 $('#orderBtn')?.addEventListener('click',()=>{modal(`<h2>Paper order — ${esc(selected.symbol)}</h2>
  <label class="fld">Type<select id="ordType"><option value="limit-buy">Limit buy</option><option value="limit-sell">Limit sell</option>
  <option value="tp">Take profit</option><option value="sl">Stop loss</option></select></label>
  <label class="fld">Trigger price (USD)<input id="ordPrice" type="number" step="any" value="${selected.priceUsd}"></label>
  <label class="fld">Buy amount USD / sell %<input id="ordSize" type="number" value="100"></label>
  <div class="quick"><button class="primary" id="ordSave">Create paper order</button><button class="ghost" id="ordCancel">Cancel</button></div>`);
  $('#ordCancel').onclick=closeModal;$('#ordSave').onclick=()=>{const type=$('#ordType').value,size=num($('#ordSize').value);
   if(!(num($('#ordPrice').value)>0)||!(size>0))return toast('Enter valid price and size');
   state.orders.unshift({id:'o'+Date.now(),type,chain:selected.chain,address:selected.address,symbol:selected.symbol,
    triggerPrice:num($('#ordPrice').value),amountUsd:type==='limit-buy'?size:undefined,pct:type==='limit-buy'?undefined:Math.min(100,size),status:'open',ts:Date.now()});
   save();closeModal();toast('Paper order created');view='orders';render()}});
 $('#alertBtn')?.addEventListener('click',()=>{modal(`<h2>Price alert — ${esc(selected.symbol)}</h2>
  <label class="fld">Direction<select id="alDir"><option value="above">Above</option><option value="below">Below</option></select></label>
  <label class="fld">Target price (USD)<input id="alPrice" type="number" step="any" value="${selected.priceUsd}"></label>
  <div class="quick"><button class="primary" id="alSave">Create alert</button><button class="ghost" id="alCancel">Cancel</button></div>`);
  $('#alCancel').onclick=closeModal;$('#alSave').onclick=()=>{if(!(num($('#alPrice').value)>0))return toast('Enter valid price');
   state.alerts.unshift({id:'a'+Date.now(),chain:selected.chain,address:selected.address,symbol:selected.symbol,
    direction:$('#alDir').value,targetPrice:num($('#alPrice').value),status:'open',ts:Date.now()});
   save();closeModal();toast('Alert created');view='alerts';render()}});
 $('#intelAdd')?.addEventListener('click',()=>{const c=$('#intelChain').value,a=$('#intelAddr').value.trim();
  if(!isValidWatchWallet(c,a))return toast('Invalid public address for '+NETWORKS[c].name);
  if(state.intel.some(w=>w.chain===c&&w.address.toLowerCase()===a.toLowerCase()))return toast('Wallet already tracked');
  state.intel.unshift({chain:c,address:a,label:$('#intelLabel').value.trim()});save();toast('Wallet tracked (watch-only)');render()});
 v.querySelectorAll('[data-intel-del]').forEach(b=>b.onclick=()=>{state.intel.splice(num(b.dataset.intelDel),1);save();render()});
 $('#burnAdd')?.addEventListener('click',()=>{const c=$('#burnChain').value,a=$('#burnAddr').value.trim();
  if(!isValidWatchWallet(c,a))return toast('Invalid public address for '+NETWORKS[c].name);
  state.burner={chain:c,address:a,watchOnly:true};save();toast('Watch-only address saved');render()});
 $('#burnCopy')?.addEventListener('click',async()=>{await navigator.clipboard?.writeText(state.burner.address);toast('Receive address copied')});
 $('#burnRemove')?.addEventListener('click',()=>confirmBox('Remove watch-only wallet?','This only removes the saved public address from this browser.','Remove',()=>{state.burner=null;save();render()}));
 v.querySelectorAll('[data-open-pos]').forEach(b=>b.onclick=()=>{selected=tokens.find(t=>tokenKey(t.chain,t.address)===b.dataset.openPos)||selected;view='trade';render()});
 $('#resetPaper')?.addEventListener('click',()=>confirmBox('Reset paper account?','Cash, positions, orders, alerts and history in this browser will reset.','Reset paper',()=>{
  const keep={intel:state.intel,prefs:state.prefs,burner:state.burner,settings:state.settings};state={...emptyState(),...keep};save();render()}));
 v.querySelectorAll('[data-order-cancel]').forEach(b=>b.onclick=()=>{const o=state.orders.find(x=>x.id===b.dataset.orderCancel);if(o)o.status='cancelled';save();render()});
 v.querySelectorAll('[data-alert-cancel]').forEach(b=>b.onclick=()=>{const a=state.alerts.find(x=>x.id===b.dataset.alertCancel);if(a)a.status='cancelled';save();render()});
 v.querySelectorAll('[data-pref]').forEach(c=>c.onchange=()=>{state.prefs[c.dataset.pref]=c.checked;save();toast('Preference saved')});
 $('#saveSettings')?.addEventListener('click',()=>{state.settings={preset:num($('#setPreset').value)||100,slippageBps:num($('#setSlip').value),priorityUsd:num($('#setPrio').value)};save();toast('Settings saved')});
 $('#adminUnlock')?.addEventListener('click',()=>confirmBox('Admin preview','Demo gate only. Real admin needs backend authentication and role checks.','Unlock preview',()=>{adminUnlocked=true;render()}));
 $('#adminLock')?.addEventListener('click',()=>{adminUnlocked=false;render()});

 // Jupiter-style swap / bridge controls
 $('#swapChain')?.addEventListener('change',e=>{state.swap.chain=e.target.value;
  state.swap.fromSym=COMMON_TOKENS[e.target.value][0].symbol;state.swap.toSym=COMMON_TOKENS[e.target.value][1].symbol;save();render()});
 $('#swapAmt')?.addEventListener('input',e=>{state.swap.amount=num(e.target.value);save()});
 $('#swapAmt')?.addEventListener('change',()=>render());
 $('#swapFlip')?.addEventListener('click',()=>{[state.swap.fromSym,state.swap.toSym]=[state.swap.toSym,state.swap.fromSym];save();render()});
 v.querySelectorAll('[data-tokenpick]').forEach(b=>b.onclick=()=>{const sidePick=b.dataset.tokenpick,sw=state.swap;
  const commons=COMMON_TOKENS[sw.chain],extra=selected&&selected.chain===sw.chain?[selected.symbol]:[];
  const syms=[...new Set([...commons.map(t=>t.symbol),...extra])];
  modal(`<h2>Select token — ${esc(NETWORKS[sw.chain].name)}</h2>`+syms.map(sym=>`<button class="navbtn" data-pick="${esc(sym)}">${esc(sym)}</button>`).join('')+
  `<p class="muted small">Or search/paste any contract in the top search to trade it in Trenches/Trade.</p>`);
  document.querySelectorAll('[data-pick]').forEach(x=>x.onclick=()=>{if(sidePick==='from')state.swap.fromSym=x.dataset.pick;else state.swap.toSym=x.dataset.pick;save();closeModal();render()})});
 $('#swapExec')?.addEventListener('click',()=>{try{const sw=state.swap,commons=COMMON_TOKENS[sw.chain];
   const from=commons.find(t=>t.symbol===sw.fromSym)||(selected?{symbol:selected.symbol,address:selected.address,chain:sw.chain,priceUsd:selected.priceUsd}:commons[0]);
   const to=commons.find(t=>t.symbol===sw.toSym)||(selected?{symbol:selected.symbol,address:selected.address,chain:sw.chain}:commons[1]);
   const prev=swapPreview({fromToken:from,toToken:to,amount:sw.amount,priceUsd:from.priceUsd||(from.symbol==='SOL'?150:1),feeBps:CFG.platformFeeBps,slippageBps:state.settings.slippageBps});
   confirmBox('Confirm paper swap',`${prev.amount} ${prev.from} → est. ${fmtUsd(prev.estimatedOutUsd)} ${prev.to}. Paper only, no broadcast.`,'Paper swap',()=>{
    state.trades.unshift({id:'s'+Date.now(),side:'buy',chain:sw.chain,address:to.address,symbol:to.symbol,amountUsd:prev.amountUsd,qty:0,price:0,fee:prev.feeUsd,impact:0,ts:Date.now(),paper:true,swap:true});
    state.feesPaid=(state.feesPaid||0)+prev.feeUsd;save();toast('Paper swap recorded — not broadcast');render()});
  }catch(e){toast(e.message)}});
 $('#jupBtn')?.addEventListener('click',async()=>{const box=$('#jupQuote');box.innerHTML='<p class="muted">Fetching Jupiter quote…</p>';
  try{const sw=state.swap,commons=COMMON_TOKENS.solana;
   const from=commons.find(t=>t.symbol===sw.fromSym),to=commons.find(t=>t.symbol===sw.toSym)||(selected?{symbol:selected.symbol,address:selected.address}:null);
   if(!from||!to)throw new Error('Pick SOL/USDC/USDT or a selected Solana token for Jupiter quote');
   const url=jupiterQuoteUrl({inputMint:from.address,outputMint:to.address,amountLamports:Math.floor(sw.amount*10**(from.decimals||6)),slippageBps:state.settings.slippageBps,platformFeeBps:CFG.jupiterFeeAccount?CFG.platformFeeBps:0});
   const q=await fetchJson(url);
   box.innerHTML=`<div class="kv"><span>Jupiter live quote</span><b class="num">out ${esc(q.outAmount)} raw units</b></div>
   <div class="kv"><span>Price impact</span><b>${esc(q.priceImpactPct||'—')}%</b></div>
   <p class="muted small">Read-only quote. No transaction built/signed in paper mode.${CFG.jupiterFeeAccount?'':' Platform fee account not set — not collecting.'}</p>`;
  }catch(e){box.innerHTML=`<div class="warn">Jupiter quote unavailable: ${esc(e.message)}</div>`}});
 const bridgeUpd=()=>{state.bridge={fromChain:$('#bridgeFrom').value,toChain:$('#bridgeTo').value,token:$('#bridgeToken').value,amountUsd:num($('#bridgeAmt').value)};save();render()};
 ['bridgeFrom','bridgeTo','bridgeToken'].forEach(id=>$('#'+id)?.addEventListener('change',bridgeUpd));
 $('#bridgeAmt')?.addEventListener('change',bridgeUpd);
 $('#bridgeFlip')?.addEventListener('click',()=>{[state.bridge.fromChain,state.bridge.toChain]=[state.bridge.toChain,state.bridge.fromChain];save();render()});
 $('#bridgeExec')?.addEventListener('click',()=>{try{const prev=bridgePreview(state.bridge);
   modal(`<h2>Bridge preview — paper</h2><p>${esc(NETWORKS[prev.fromChain].name)} → ${esc(NETWORKS[prev.toChain].name)} · ${esc(prev.token)} ${fmtUsd(prev.amountUsd)}</p>
   <div class="kv"><span>Best route</span><b>${esc(prev.best.name)}</b></div>
   <div class="kv"><span>Estimated receive</span><b class="num">${fmtUsd(prev.best.estimatedOutUsd)}</b></div>
   <div class="kv"><span>ETA / fee</span><b>~${prev.best.etaMin} min · ${fmtUsd(prev.best.feeUsd)}</b></div>
   <p class="warn">Preview only — no bridge transaction created, nothing submitted. Live needs provider + refund/recovery monitoring + signer audit.</p>
   <button class="primary" onclick="document.querySelector('#modal').classList.add('hidden')">Close</button>`);
  }catch(e){toast(e.message)}});
 v.querySelectorAll('[data-ordertype]').forEach(b=>b.onclick=()=>{v.querySelectorAll('[data-ordertype]').forEach(x=>x.classList.toggle('on',x===b));
  if(b.dataset.ordertype!=='market')toast(b.dataset.ordertype.toUpperCase()+' paper orders: create from Trade panel Limit/TP/SL');});
 $('#swapSettings')?.addEventListener('click',()=>modal(`<h2>Swap settings</h2>
  <div class="seg"><button class="on">Ultra (best route)</button><button>Manual</button></div>
  <label class="fld">Slippage (bps)<input id="setSlip2" type="number" value="${state.settings.slippageBps}"></label>
  <label class="fld">Priority fee preview (USD)<input id="setPrio2" type="number" step="0.01" value="${state.settings.priorityUsd}"></label>
  <p class="muted small">Ultra = best net-output route preview. Manual = choose route in Trade panel. Paper only.</p>
  <button class="primary" id="setSave2">Save</button>`)||($('#setSave2').onclick=()=>{state.settings.slippageBps=num($('#setSlip2').value);state.settings.priorityUsd=num($('#setPrio2').value);save();closeModal();render()}));
 $('#bbBuy')?.addEventListener('click',()=>{side='buy';render();window.scrollTo({top:0,behavior:'smooth'})});
 $('#bbSell')?.addEventListener('click',()=>{side='sell';render();window.scrollTo({top:0,behavior:'smooth'})});
 $('#tgBtn2')?.addEventListener('click',()=>window.open('https://t.me/RugShieldDEXBot','_blank','noopener'));
}
$('#networkSel').innerHTML='<option value="all">All networks</option>'+CHAINS.map(c=>`<option value="${c}">${NETWORKS[c].icon} ${NETWORKS[c].name} · ${NETWORKS[c].native}</option>`).join('');
$('#networkSel').onchange=e=>{chain=e.target.value;render()};
$('#searchForm').onsubmit=e=>{e.preventDefault();search($('#searchInput').value)};
$('#homeBrand').onclick=e=>{e.preventDefault();view='trade';render()};
$('#menuBtn').onclick=()=>{$('#moreBtn')?.click()};
$('#walletBtn').onclick=()=>{view='burner';render();toast('Live wallet connect locked — watch-only preview available')};
$('#tgBtn').onclick=()=>modal(`<h2>Telegram authentication — Preview</h2>
 <p class="muted">Open the RugShield bot / Mini App. initData is verified server-side against the bot token; returning users restore their account. Telegram login never authorizes wallet signing or recovery.</p>
 <div class="quick"><a class="primary" style="padding:10px 16px;border-radius:10px;color:#04150c;font-weight:800" href="https://t.me/RugShieldDEXBot" target="_blank" rel="noopener">Open @RugShieldDEXBot</a>
 <button class="ghost" onclick="document.querySelector('#modal').classList.add('hidden')">Close</button></div>`);
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();
  modal(`<h2>Search</h2><input id="cmdQ" placeholder="Token, contract, or section…" style="width:100%" aria-label="Command search">
  <div class="accordion">${NAV.map(([id,icon,label])=>`<button data-cmdnav="${id}">${icon} ${label}</button>`).join('')}</div>`);
  document.querySelectorAll('[data-cmdnav]').forEach(b=>b.onclick=()=>{view=b.dataset.cmdnav;closeModal();render()});
  $('#cmdQ').addEventListener('keydown',ev=>{if(ev.key==='Enter'){closeModal();search(ev.target.value)}});$('#cmdQ').focus()}
 if(e.key==='Escape'){closeModal();$('#sheet').classList.add('hidden')}});
render();loadTokens().then(()=>{checkTriggers();render()});
setInterval(async()=>{await loadTokens();checkTriggers();if(view!=='trade')render();else renderStatus()},90000);
