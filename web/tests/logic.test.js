import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePair,bestPairPerToken,rugScore,sortTokens,filterChain,feeFor,feeProjection,
 jupiterQuoteUrl,emptyState,paperBuy,paperSell,positionPnl,orderTriggered,alertTriggered,
 toggleWatchlist,isTokenAddress,guessChains,fmtUsd,fmtAge} from '../logic.js';

const pair=(over={})=>({chainId:'solana',dexId:'raydium',pairAddress:'Pair1111111111111111111111111111111111111',
 baseToken:{address:'So11111111111111111111111111111111111111112',symbol:'SOL',name:'Wrapped SOL'},
 quoteToken:{symbol:'USDC'},priceUsd:'100',liquidity:{usd:500000},volume:{h24:200000},
 fdv:1000000,marketCap:900000,priceChange:{h24:5,h1:1},txns:{h24:{buys:100,sells:80}},
 pairCreatedAt:Date.now()-30*864e5,info:{websites:[{url:'https://solana.com'}],socials:[{type:'twitter',url:'https://x.com/solana'}]},...over});

test('normalize + best pair per token + chain filter',()=>{
  const t=normalizePair(pair()); assert.equal(t.symbol,'SOL'); assert.equal(t.liquidityUsd,500000);
  assert.equal(normalizePair(pair({chainId:'unknown'})),null);
  const list=bestPairPerToken([pair(),pair({liquidity:{usd:10}}),pair({chainId:'base',
    baseToken:{address:'0x'+'a'.repeat(40),symbol:'B',name:'B'}})]);
  assert.equal(list.length,2); assert.equal(filterChain(list,'base').length,1);
});
test('rug score good vs dust',()=>{
  assert.ok(rugScore(normalizePair(pair())).score>=65);
  const dust=rugScore(normalizePair(pair({liquidity:{usd:100},volume:{h24:10},fdv:1e9,
    pairCreatedAt:Date.now()-60000,info:{}})));
  assert.equal(dust.verdict,'AVOID'); assert.ok(dust.warnings.length>=2);
});
test('sort trending/new',()=>{
  const a=normalizePair(pair()), b=normalizePair(pair({pairCreatedAt:Date.now(),
    baseToken:{address:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',symbol:'USDC',name:'USD Coin'}}));
  assert.equal(sortTokens([a,b],'new')[0].symbol,'USDC');
});
test('fees + projection + jupiter url',()=>{
  assert.equal(feeFor(1000,50),5); assert.throws(()=>feeFor(10,2000));
  const p=feeProjection({dailyVolumeUsd:50000,feeBps:50,days:30,referralSharePct:20});
  assert.equal(p.daily,250); assert.equal(p.gross,7500); assert.equal(p.net,6000);
  const u=jupiterQuoteUrl({outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',amountLamports:1e8,platformFeeBps:50});
  assert.match(u,/platformFeeBps=50/); assert.match(u,/amount=100000000/);
  assert.throws(()=>jupiterQuoteUrl({outputMint:'nope',amountLamports:1}));
});
test('paper buy/sell/pnl/watchlist',()=>{
  const s=emptyState(), t=normalizePair(pair());
  const buy=paperBuy(s,t,1000,50); assert.ok(buy.qty>0); assert.equal(s.cash,9000); assert.equal(s.feesPaid,5);
  assert.throws(()=>paperBuy(s,t,99999));
  const pos=Object.values(s.positions)[0]; assert.ok(positionPnl(pos,110).pnl>0);
  const sell=paperSell(s,t,100,50); assert.ok(sell.amountUsd>900); assert.equal(Object.keys(s.positions).length,0);
  assert.equal(toggleWatchlist(s,t),true); assert.equal(toggleWatchlist(s,t),false);
});
test('orders + alerts trigger',()=>{
  assert.equal(orderTriggered({type:'limit-buy',status:'open',triggerPrice:90},85),true);
  assert.equal(orderTriggered({type:'tp',status:'open',triggerPrice:120},110),false);
  assert.equal(orderTriggered({type:'sl',status:'filled',triggerPrice:90},10),false);
  assert.equal(alertTriggered({direction:'above',status:'open',targetPrice:110},111),true);
});
test('address detection + fmt',()=>{
  assert.ok(isTokenAddress('0x'+'b'.repeat(40))); assert.deepEqual(guessChains('0x'+'b'.repeat(40)),['bsc','ethereum','base']);
  assert.deepEqual(guessChains('So11111111111111111111111111111111111111112'),['solana']);
  assert.equal(fmtUsd(1500000),'$1.50M'); assert.equal(fmtAge(Date.now()-7200e3),'2.0h');
});
import {riskCategory,routeComparison,simulateTrade,isValidWatchWallet,NETWORKS} from '../logic.js';
test('risk category never guarantees safe',()=>{const r=riskCategory(normalizePair(pair()));
 assert.ok(['Low observed risk','Caution'].includes(r.category)); assert.match(r.note,/Never a guarantee/);
 assert.ok(r.evidence.some(e=>!e.verified)); assert.equal(riskCategory(null).category,'Unknown / Insufficient data');});
test('routes sorted by net output + simulation paper',()=>{const t=normalizePair(pair());
 const routes=routeComparison(t,1000,50,100); assert.ok(routes[0].expectedOutUsd>=routes[1].expectedOutUsd);
 const s=simulateTrade(t,'buy',1000); assert.equal(s.paper,true); assert.equal(s.broadcast,false); assert.ok(s.receipt.minReceivedUsd>0);});
test('watch wallet validation + networks',()=>{assert.equal(Object.keys(NETWORKS).length,5);
 assert.ok(isValidWatchWallet('base','0x'+'c'.repeat(40))); assert.equal(isValidWatchWallet('solana','0x'+'c'.repeat(40)),false);});

import {COMMON_TOKENS,swapPreview,bridgePreview,BRIDGE_STATES,portfolioAllocation,trenchesBuckets} from '../logic.js';
test('swap preview validates + jupiter solana',()=>{
 const s=swapPreview({fromToken:COMMON_TOKENS.solana[0],toToken:COMMON_TOKENS.solana[1],amount:2,priceUsd:100});
 assert.equal(s.paper,true);assert.match(s.provider,/Jupiter/);assert.ok(s.minReceivedUsd<s.estimatedOutUsd);
 assert.throws(()=>swapPreview({fromToken:COMMON_TOKENS.solana[0],toToken:COMMON_TOKENS.base[0],amount:1}),/Bridge/);
});
test('bridge preview states, no fake completion',()=>{
 const b=bridgePreview({fromChain:'solana',toChain:'base',token:'USDC',amountUsd:500});
 assert.equal(b.broadcast,false);assert.ok(b.best.estimatedOutUsd<500);assert.ok(BRIDGE_STATES.includes('REFUND_PENDING'));
 assert.throws(()=>bridgePreview({fromChain:'base',toChain:'base',amountUsd:10}),/different/);
});
test('portfolio allocation + trenches buckets',()=>{
 const rows=portfolioAllocation({a:{symbol:'A',qty:2,costUsd:10},b:{symbol:'B',qty:1,costUsd:5}},p=>p.symbol==='A'?10:20);
 assert.equal(rows[0].allocationPct,50);
 const bk=trenchesBuckets([{symbol:'X',liquidityUsd:200000,volume24h:5000,pairCreatedAt:1,change24h:5}]);
 assert.equal(bk.migrated.length,1);assert.equal(bk.soon.length,1);
});
