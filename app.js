import {CHAINS,CHAIN_LABEL,bestPairPerToken,sortTokens,filterChain,rugScore,paperBuy,paperSell,
 positionPnl,orderTriggered,alertTriggered,toggleWatchlist,emptyState,fmtUsd,fmtPrice,fmtAge,fmtPct,
 shortAddr,isTokenAddress,guessChains,tokenKey,feeProjection,jupiterQuoteUrl,num} from './logic.js';

const CFG = window.RUGSHIELD_CONFIG || {platformFeeBps:50,jupiterFeeAccount:'',evmQuoteBackendUrl:'',referralSharePct:20};
const DEX = 'https://api.dexscreener.com';
const LS = 'rugshield.web.v1';
const $ = s => document.querySelector(s);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https:\/\//.test(u||'') ? u : '';

let state = load(); let tokens = []; let selected = null;
let chainFilter = 'all'; let listMode = 'trending'; let sideMode = 'trading';
let priceCache = {}; // tokenKey -> token (latest known)

function load(){ try{ const s=JSON.parse(localStorage.getItem(LS)); if(s&&s.positions) return {...emptyState(),...s}; }catch{} return emptyState(); }
function save(){ localStorage.setItem(LS, JSON.stringify(state)); }
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),3400); }

async function getJson(url){ const r=await fetch(url,{headers:{accept:'application/json'}});
  if(!r.ok) throw new Error('API '+r.status); return r.json(); }

// Discovery: DexScreener boosts (trending) + latest profiles (new), then pair data per chain.
async function discover(){
  const [boosts,profiles] = await Promise.allSettled([
    getJson(DEX+'/token-boosts/top/v1'), getJson(DEX+'/token-profiles/latest/v1')]);
  const refs=[];
  for(const r of [boosts,profiles]) if(r.status==='fulfilled'&&Array.isArray(r.value))
    for(const x of r.value) if(CHAINS.includes(x.chainId)&&x.tokenAddress) refs.push(x);
  const byChain={}; for(const x of refs) (byChain[x.chainId]??=[]).push(x.tokenAddress);
  const pairLists=await Promise.allSettled(Object.entries(byChain).map(([c,addrs])=>
    getJson(`${DEX}/tokens/v1/${c}/${[...new Set(addrs)].slice(0,30).join(',')}`)));
  let pairs=[]; for(const r of pairLists) if(r.status==='fulfilled')
    pairs.push(...(Array.isArray(r.value)?r.value:(r.value.pairs||[])));
  if(!pairs.length){ // fallback: broad searches so terminal is never empty
    const searches=await Promise.allSettled(['SOL','ETH','BNB','TON'].map(q=>
      getJson(DEX+'/latest/dex/search?q='+encodeURIComponent(q))));
    for(const r of searches) if(r.status==='fulfilled') pairs.push(...(r.value.pairs||[]));
  }
  return bestPairPerToken(pairs);
}
async function fetchToken(chain,address){
  const data=await getJson(`${DEX}/token-pairs/v1/${chain}/${encodeURIComponent(address)}`);
  const list=bestPairPerToken(Array.isArray(data)?data:(data.pairs||[]));
  return list.find(t=>tokenKey(t.chain,t.address)===tokenKey(chain,address))||list[0]||null;
}
async function search(q){
  q=q.trim(); if(!q) return discover();
  if(isTokenAddress(q)){
    for(const c of guessChains(q)){ const t=await fetchToken(c,q).catch(()=>null); if(t) return [t]; }
    return [];
  }
  const data=await getJson(DEX+'/latest/dex/search?q='+encodeURIComponent(q));
  return bestPairPerToken(data.pairs||[]);
}

function scoreBadge(t){ const s=rugScore(t);
  const cls=s.score>=65?'good':s.score>=40?'mid':'bad';
  return `<span class="score ${cls}" title="Rug score">${s.score}</span>`; }
function renderList(){
  let list = listMode==='watchlist'
    ? state.watchlist.map(w=>priceCache[tokenKey(w.chain,w.address)]||{...w,priceUsd:0,change24h:0,liquidityUsd:0,volume24h:0})
    : sortTokens(tokens, listMode);
  list = filterChain(list, chainFilter).slice(0,60);
  $('#tokenList').innerHTML = list.length ? list.map(t=>`
    <button class="token-row ${selected&&tokenKey(selected.chain,selected.address)===tokenKey(t.chain,t.address)?'sel':''}"
      data-chain="${esc(t.chain)}" data-addr="${esc(t.address)}">
      <span class="tok">${t.imageUrl?`<img src="${esc(safeUrl(t.imageUrl))}" alt="" loading="lazy" onerror="this.remove()">`:''}
        <span><b>${esc(t.symbol)}</b> <small>${esc(CHAIN_LABEL[t.chain]||t.chain)} · ${fmtAge(t.pairCreatedAt)}</small><br>
        <small>${esc(t.name||shortAddr(t.address))}</small></span></span>
      <span class="mono">${fmtPrice(t.priceUsd)}<br><span class="${t.change24h>=0?'up':'down'}">${fmtPct(t.change24h)}</span></span>
      <span class="mono">${fmtUsd(t.liquidityUsd)}<br><small class="muted">vol ${fmtUsd(t.volume24h)}</small></span>
      ${scoreBadge(t)}
    </button>`).join('')
    : '<p class="muted pad">No tokens found. Try another chain or paste a contract.</p>';
  document.querySelectorAll('.token-row').forEach(el=>el.onclick=()=>selectToken(el.dataset.chain,el.dataset.addr));
}
async function selectToken(chain,address){
  const known=priceCache[tokenKey(chain,address)];
  if(known){ selected=known; renderList(); renderDetail(); }
  try{ const t=await fetchToken(chain,address);
    if(t){ selected=t; priceCache[tokenKey(t.chain,t.address)]=t; renderList(); renderDetail(); renderSide(); }
    else if(!known) toast('Token not found on DexScreener for '+chain);
  }catch(e){ toast('DexScreener fetch failed: '+e.message); }
}
function stat(label,value){ return `<div class="stat"><small>${label}</small><b>${value}</b></div>`; }
function renderDetail(){
  const t=selected, el=$('#detail'); if(!t) return;
  const s=rugScore(t), pos=state.positions[tokenKey(t.chain,t.address)];
  const watched=state.watchlist.some(w=>tokenKey(w.chain,w.address)===tokenKey(t.chain,t.address));
  const socials=[...t.websites.map(u=>({type:'website',url:u})),...t.socials]
    .filter(x=>safeUrl(x.url)).map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.type)}</a>`).join(' · ');
  el.innerHTML=`
  <div class="detail-head">
    ${t.imageUrl?`<img src="${esc(safeUrl(t.imageUrl))}" alt="" onerror="this.remove()">`:''}
    <div><h2>${esc(t.symbol)} <small class="muted">${esc(t.name)}</small></h2>
    <span class="mono muted">${esc(CHAIN_LABEL[t.chain])} · ${esc(t.dex)} · ${esc(shortAddr(t.address))}
      <button class="link" id="copyAddr" type="button">copy</button></span><br>
    <span class="mono" style="font-size:18px">${fmtPrice(t.priceUsd)}</span>
    <span class="${t.change24h>=0?'up':'down'}">${fmtPct(t.change24h)} 24h</span>
    ${socials?`<br><span class="small">${socials}</span>`:''}</div>
    <span style="margin-left:auto;display:flex;gap:6px">
      <button class="ghost" id="watchBtn" type="button">${watched?'⭐ Watching':'☆ Watch'}</button>
      <button class="ghost" id="alertBtn" type="button">🔔 Alert</button></span>
  </div>
  <div class="stats">
    ${stat('Liquidity',fmtUsd(t.liquidityUsd))}${stat('Volume 24h',fmtUsd(t.volume24h))}
    ${stat('Market cap',fmtUsd(t.mcap))}${stat('FDV',fmtUsd(t.fdv))}
    ${stat('Pair age',fmtAge(t.pairCreatedAt))}${stat('Txns 24h',t.txns24h.toLocaleString())}
    ${stat('1h',fmtPct(t.change1h))}${stat('6h',fmtPct(t.change6h))}
  </div>
  <iframe class="chart" title="DexScreener chart" loading="lazy"
    src="https://dexscreener.com/${esc(t.chain)}/${esc(t.pairAddress)}?embed=1&theme=dark&trades=0&info=0"></iframe>
  <p class="src">Chart &amp; market data source: DexScreener. Rug score is a heuristic, never a safety guarantee.</p>
  <div class="card" style="margin-top:10px">
    <h3>🛡️ Rug score: ${s.score}/100 — ${esc(s.verdict)}</h3>
    ${s.warnings.length?`<p class="warn">⚠️ ${s.warnings.map(esc).join(' · ')}</p>`:''}
    <div class="small">${s.checks.map(c=>`<span class="${c.ok?'check-ok':'check-bad'}">${c.ok?'✓':'✗'} ${esc(c.label)}</span>`).join(' &nbsp; ')}</div>
    ${pos?`<p class="small">Your paper position: <b class="mono">${pos.qty.toPrecision(6)} ${esc(t.symbol)}</b>
      avg ${fmtPrice(pos.avgPrice)} · PnL <b class="${positionPnl(pos,t.priceUsd).pnl>=0?'up':'down'}">
      ${fmtUsd(positionPnl(pos,t.priceUsd).pnl)} (${fmtPct(positionPnl(pos,t.priceUsd).pnlPct)})</b></p>`:''}
  </div>
  <div class="trade-grid">
    <div class="card"><h3>Paper buy</h3>
      <div class="amt-row">${[10,50,100,500].map(a=>`<button data-buyamt="${a}" type="button">$${a}</button>`).join('')}</div>
      <label class="fld">Amount (paper USD)<input id="buyAmt" type="number" value="50" min="1"></label>
      <p class="muted small">Simulated fee ${(CFG.platformFeeBps/100).toFixed(2)}% disclosed · slippage/impact simulated from liquidity.</p>
      <button class="buy-btn" id="buyBtn" type="button">Paper buy ${esc(t.symbol)}</button>
      <label class="fld">Limit buy at price (USD)<input id="limitBuyPrice" type="number" step="any" placeholder="${t.priceUsd}"></label>
      <button class="ghost wide" id="limitBuyBtn" type="button">Place paper limit buy</button>
    </div>
    <div class="card"><h3>Paper sell</h3>
      <div class="amt-row">${[25,50,75,100].map(p=>`<button data-sellpct="${p}" type="button">${p}%</button>`).join('')}</div>
      <label class="fld">Sell % of position<input id="sellPct" type="number" value="50" min="1" max="100"></label>
      <button class="sell-btn" id="sellBtn" type="button">Paper sell ${esc(t.symbol)}</button>
      <label class="fld">TP / SL trigger price (USD)<input id="tpSlPrice" type="number" step="any" placeholder="${t.priceUsd}"></label>
      <div class="amt-row"><button id="tpBtn" type="button">Set TP</button><button id="slBtn" type="button">Set SL</button></div>
    </div>
  </div>
  <div class="card" style="margin-top:12px"><h3>Swap quote (live, read-only)</h3><div id="quoteBox">${quoteHtml(t)}</div></div>`;
  $('#copyAddr').onclick=()=>navigator.clipboard?.writeText(t.address).then(()=>toast('Contract copied'));
  $('#watchBtn').onclick=()=>{ const on=toggleWatchlist(state,t); save(); renderDetail(); renderList();
    toast(on?'Added to watchlist':'Removed from watchlist'); };
  $('#alertBtn').onclick=()=>{
    const dir=confirm('OK = alert when price goes ABOVE target\nCancel = alert when BELOW')?'above':'below';
    const target=num(prompt('Target price USD for '+t.symbol, t.priceUsd));
    if(!(target>0)) return;
    state.alerts.unshift({id:'a'+Date.now(),chain:t.chain,address:t.address,symbol:t.symbol,direction:dir,targetPrice:target,status:'open',ts:Date.now()});
    save(); renderSide(); toast('Alert set '+dir+' '+fmtPrice(target)); };
  document.querySelectorAll('[data-buyamt]').forEach(b=>b.onclick=()=>$('#buyAmt').value=b.dataset.buyamt);
  document.querySelectorAll('[data-sellpct]').forEach(b=>b.onclick=()=>$('#sellPct').value=b.dataset.sellpct);
  $('#buyBtn').onclick=()=>{ try{ const tr=paperBuy(state,t,num($('#buyAmt').value),CFG.platformFeeBps);
    save(); afterTrade('Paper bought '+fmtUsd(tr.amountUsd)+' '+t.symbol+' · fee '+fmtUsd(tr.fee)); }
    catch(e){ toast(e.message); } };
  $('#sellBtn').onclick=()=>{ try{ const tr=paperSell(state,t,num($('#sellPct').value),CFG.platformFeeBps);
    save(); afterTrade('Paper sold '+fmtUsd(tr.amountUsd)+' '+t.symbol+' · PnL '+fmtUsd(tr.pnl)); }
    catch(e){ toast(e.message); } };
  $('#limitBuyBtn').onclick=()=>addOrder('limit-buy',num($('#limitBuyPrice').value),{amountUsd:num($('#buyAmt').value)});
  $('#tpBtn').onclick=()=>addOrder('tp',num($('#tpSlPrice').value),{pct:100});
  $('#slBtn').onclick=()=>addOrder('sl',num($('#tpSlPrice').value),{pct:100});
  const qb=$('#quoteBtn'); if(qb) qb.onclick=()=>loadQuote(t);
}
function addOrder(type,triggerPrice,extra){
  if(!(triggerPrice>0)) return toast('Enter a trigger price');
  state.orders.unshift({id:'o'+Date.now(),type,chain:selected.chain,address:selected.address,
    symbol:selected.symbol,triggerPrice,status:'open',ts:Date.now(),...extra});
  save(); renderSide(); toast('Paper order placed: '+type+' @ '+fmtPrice(triggerPrice));
}
function quoteHtml(t){
  const feeNote=`Platform fee ${(CFG.platformFeeBps/100).toFixed(2)}% (${CFG.platformFeeBps} bps), disclosed`+
    (CFG.jupiterFeeAccount?'':' — fee account not configured yet, not collecting');
  if(t.chain==='solana') return `
    <label class="fld">Spend SOL<input id="quoteSol" type="number" value="0.1" step="any" min="0"></label>
    <button class="primary" id="quoteBtn" type="button">Get Jupiter quote</button>
    <p class="muted small">${feeNote}. Quote only — signing needs your external wallet / audited signer, disabled here.</p>
    <div id="quoteOut" class="small mono"></div>`;
  if(['bsc','ethereum','base'].includes(t.chain)) return `
    <p class="small">EVM quotes via 0x need an API key, so they must run through a backend proxy
    (never put the key in browser code). ${CFG.evmQuoteBackendUrl?'Backend configured.':'Backend not configured yet — see docs/WEB.md.'}</p>
    <p class="muted small">${feeNote}.</p>`;
  return `<p class="small">TON quotes (STON.fi/Omniston) need the TON adapter/backend; paper trading works now.</p>
    <p class="muted small">${feeNote}.</p>`;
}
async function loadQuote(t){
  const out=$('#quoteOut'); out.textContent='Fetching Jupiter quote…';
  try{
    const lamports=Math.floor(num($('#quoteSol').value)*1e9);
    const url=jupiterQuoteUrl({outputMint:t.address,amountLamports:lamports,slippageBps:100,platformFeeBps:CFG.platformFeeBps});
    const q=await getJson(url);
    out.innerHTML=`Out: <b>${esc(q.outAmount)}</b> base units · impact ${esc(q.priceImpactPct||'—')}% ·
      route ${(q.routePlan||[]).map(r=>esc(r.swapInfo?.label||'')).filter(Boolean).join(' → ')||'—'}<br>
      <span class="muted">Read-only quote from Jupiter. No transaction built or signed.</span>`;
  }catch(e){ out.textContent='Quote failed: '+e.message+' (Jupiter may require API key / rate limit)'; }
}
function afterTrade(msg){ toast(msg); renderPortfolio(); renderSide(); renderDetail(); }
function renderPortfolio(){
  let value=0;
  const rows=Object.values(state.positions).map(pos=>{
    const t=priceCache[tokenKey(pos.chain,pos.address)], price=t?.priceUsd||pos.avgPrice;
    const p=positionPnl(pos,price); value+=p.value;
    return `<div class="row-item"><span><b>${esc(pos.symbol)}</b> <small class="muted">${esc(CHAIN_LABEL[pos.chain])}</small>
      <button class="link x" data-open="${esc(pos.chain)}|${esc(pos.address)}" type="button">open</button></span>
      <span class="mono small">${pos.qty.toPrecision(5)} · avg ${fmtPrice(pos.avgPrice)} · now ${fmtPrice(price)}</span>
      <span class="mono small ${p.pnl>=0?'up':'down'}">${fmtUsd(p.value)} · PnL ${fmtUsd(p.pnl)} (${fmtPct(p.pnlPct)})</span></div>`;
  }).join('');
  $('#pfCash').textContent=fmtUsd(state.cash);
  $('#pfValue').textContent=fmtUsd(value);
  $('#pfFees').textContent=fmtUsd(state.feesPaid||0);
  $('#positions').innerHTML=rows||'<p class="muted small">No paper positions yet.</p>';
  document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{
    const [c,a]=b.dataset.open.split('|'); selectToken(c,a); window.scrollTo({top:0,behavior:'smooth'}); });
}
function renderSide(){
  const el=$('#sideBody');
  if(sideMode==='trading'){
    el.innerHTML=state.trades.length?state.trades.slice(0,30).map(tr=>`
      <div class="row-item"><span><b class="${tr.side==='buy'?'up':'down'}">${tr.side.toUpperCase()}</b>
        ${esc(tr.symbol)} <small class="muted">${esc(CHAIN_LABEL[tr.chain])} · ${new Date(tr.ts).toLocaleString()}</small></span>
      <span class="mono small">${fmtUsd(tr.amountUsd)} @ ${fmtPrice(tr.price)} · fee ${fmtUsd(tr.fee)}
        ${tr.pnl!==undefined?'· PnL '+fmtUsd(tr.pnl):''} · paper</span></div>`).join('')
      :'<p class="muted small">No paper trades yet.</p>';
  } else if(sideMode==='orders'){
    const open=state.orders.filter(o=>o.status==='open');
    el.innerHTML=open.length?open.map(o=>`
      <div class="row-item"><span><b>${esc(o.type)}</b> ${esc(o.symbol)}
        <button class="link x" data-cancel="${esc(o.id)}" type="button">cancel</button></span>
      <span class="mono small">trigger ${fmtPrice(o.triggerPrice)}${o.amountUsd?' · '+fmtUsd(o.amountUsd):''}${o.pct?' · '+o.pct+'%':''} · paper</span></div>`).join('')
      :'<p class="muted small">No open paper orders. Set limit/TP/SL from a token page.</p>';
    el.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>{
      state.orders=state.orders.filter(o=>o.id!==b.dataset.cancel); save(); renderSide(); });
  } else {
    el.innerHTML=state.alerts.length?state.alerts.slice(0,30).map(a=>`
      <div class="row-item"><span>🔔 <b>${esc(a.symbol)}</b> ${esc(a.direction)} ${fmtPrice(a.targetPrice)}
        <button class="link x" data-delalert="${esc(a.id)}" type="button">delete</button></span>
      <span class="mono small">${esc(a.status)} · ${esc(CHAIN_LABEL[a.chain])}</span></div>`).join('')
      :'<p class="muted small">No alerts. Use 🔔 on a token page.</p>';
    el.querySelectorAll('[data-delalert]').forEach(b=>b.onclick=()=>{
      state.alerts=state.alerts.filter(a=>a.id!==b.dataset.delalert); save(); renderSide(); });
  }
  renderPortfolio();
}
// Refresh prices for positions/orders/alerts/watchlist, then fire paper orders + alerts.
async function refreshTracked(){
  const refs=new Map();
  const add=(c,a)=>refs.set(tokenKey(c,a),[c,a]);
  Object.values(state.positions).forEach(p=>add(p.chain,p.address));
  state.orders.filter(o=>o.status==='open').forEach(o=>add(o.chain,o.address));
  state.alerts.filter(a=>a.status==='open').forEach(a=>add(a.chain,a.address));
  state.watchlist.forEach(w=>add(w.chain,w.address));
  if(selected) add(selected.chain,selected.address);
  await Promise.allSettled([...refs.values()].map(async([c,a])=>{
    const t=await fetchToken(c,a); if(t) priceCache[tokenKey(c,a)]=t; }));
  for(const o of state.orders){
    const t=priceCache[tokenKey(o.chain,o.address)]; if(!t||!orderTriggered(o,t.priceUsd)) continue;
    try{
      if(o.type==='limit-buy') paperBuy(state,t,o.amountUsd||50,CFG.platformFeeBps);
      else paperSell(state,t,o.pct||100,CFG.platformFeeBps);
      o.status='filled'; toast('Paper order filled: '+o.type+' '+o.symbol+' @ '+fmtPrice(t.priceUsd));
    }catch(e){ o.status='failed'; toast('Order failed: '+e.message); }
  }
  for(const a of state.alerts){
    const t=priceCache[tokenKey(a.chain,a.address)];
    if(t&&alertTriggered(a,t.priceUsd)){ a.status='triggered';
      toast('🔔 '+a.symbol+' '+a.direction+' '+fmtPrice(a.targetPrice)+' (now '+fmtPrice(t.priceUsd)+')'); }
  }
  if(selected){ const t=priceCache[tokenKey(selected.chain,selected.address)]; if(t) selected=t; renderDetail(); }
  save(); renderSide(); renderList();
}
async function loadList(loader){
  $('#tokenList').innerHTML='<p class="muted pad">Loading live pairs from DexScreener…</p>';
  try{ tokens=await loader();
    for(const t of tokens) priceCache[tokenKey(t.chain,t.address)]=t;
    $('#updatedAt').textContent=new Date().toLocaleTimeString();
    renderList(); renderSide();
    if(!selected&&tokens.length) selectToken(sortTokens(tokens,'trending')[0].chain,sortTokens(tokens,'trending')[0].address);
  }catch(e){ $('#tokenList').innerHTML='<p class="warn pad">DexScreener unavailable: '+esc(e.message)+'. Try Refresh.</p>'; }
}
function renderFeeCalc(){
  const vol=num($('#calcVol').value), bps=num($('#calcBps').value);
  try{ const p=feeProjection({dailyVolumeUsd:vol,feeBps:bps,days:30,referralSharePct:CFG.referralSharePct});
    $('#calcOut').innerHTML=`At ${fmtUsd(vol)}/day and ${(bps/100).toFixed(2)}% fee:<br>
      <b>${fmtUsd(p.daily)}/day</b> · <b>${fmtUsd(p.gross)}/30d gross</b><br>
      Referral share (${CFG.referralSharePct}%): ${fmtUsd(p.referral)} · Net: <b>${fmtUsd(p.net)}/30d</b>`;
  }catch(e){ $('#calcOut').textContent=e.message; }
}
// init
$('#chainBar').innerHTML=['all',...CHAINS].map(c=>
  `<button data-chain="${c}" class="${c==='all'?'on':''}" type="button">${c==='all'?'All chains':CHAIN_LABEL[c]}</button>`).join('');
document.querySelectorAll('#chainBar button').forEach(b=>b.onclick=()=>{
  chainFilter=b.dataset.chain;
  document.querySelectorAll('#chainBar button').forEach(x=>x.classList.toggle('on',x===b)); renderList(); });
document.querySelectorAll('#listTabs button').forEach(b=>b.onclick=()=>{
  listMode=b.dataset.mode;
  document.querySelectorAll('#listTabs button').forEach(x=>x.classList.toggle('on',x===b));
  if(listMode==='watchlist') refreshTracked(); else renderList(); });
document.querySelectorAll('#sideTabs button').forEach(b=>b.onclick=()=>{
  sideMode=b.dataset.side;
  document.querySelectorAll('#sideTabs button').forEach(x=>x.classList.toggle('on',x===b)); renderSide(); });
$('#searchForm').onsubmit=e=>{ e.preventDefault(); const q=$('#searchInput').value;
  loadList(async()=>{ const r=await search(q); if(r.length===1) setTimeout(()=>selectToken(r[0].chain,r[0].address),0); return r; }); };
$('#refreshList').onclick=()=>loadList(discover);
$('#refreshSide').onclick=async()=>{ await refreshTracked(); toast('Prices refreshed, orders/alerts checked'); };
$('#resetPaper').onclick=()=>{ if(confirm('Reset paper portfolio, orders, alerts and watchlist?')){
  state=emptyState(); save(); renderSide(); renderDetail(); renderList(); toast('Paper account reset to $10,000'); } };
$('#walletBtn').onclick=()=>toast('Wallet connect is external-signing only and live signing is disabled until backend/signer audit. Paper mode needs no wallet. Never enter a seed phrase.');
$('#feeSummary').textContent=`Swap fee ${(CFG.platformFeeBps/100).toFixed(2)}% disclosed · referral ${CFG.referralSharePct}% of fee · premium planned.`;
$('#calcBps').value=CFG.platformFeeBps;
$('#calcVol').oninput=renderFeeCalc; $('#calcBps').oninput=renderFeeCalc; renderFeeCalc();
renderSide(); loadList(discover);
setInterval(()=>{ refreshTracked().catch(()=>{}); }, 60000);
