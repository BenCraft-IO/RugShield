import { db } from 'sdk';
import { eq, and, desc } from 'sdk/db';
import { users, positions, orders, alerts, trades } from '../schema.js';
import { START_CASH, buyFill, sellFill } from './paper.js';
import { scanToken } from './dex.js';

export async function ensureUser(tgId){
  let u = await db.select().from(users).where(eq(users.tgId,tgId)).get();
  if(!u){ await db.insert(users).values({tgId,cash:START_CASH,killed:false}).run();
    u = await db.select().from(users).where(eq(users.tgId,tgId)).get(); }
  return u;
}
export async function setLastScan(tgId,s){ await ensureUser(tgId);
  await db.update(users).set({lastChain:s.chain,lastAddress:s.address,lastSymbol:s.symbol,lastPrice:s.priceUsd,lastLiquidity:s.liquidityUsd})
    .where(eq(users.tgId,tgId)).run(); }
export async function portfolio(tgId){ const user=await ensureUser(tgId);
  const pos=await db.select().from(positions).where(eq(positions.userId,tgId)).all();
  const open=await db.select().from(orders).where(and(eq(orders.userId,tgId),eq(orders.status,'open'))).all();
  const al=await db.select().from(alerts).where(and(eq(alerts.userId,tgId),eq(alerts.status,'open'))).all();
  const hist=await db.select().from(trades).where(eq(trades.userId,tgId)).orderBy(desc(trades.id)).limit(20).all();
  return {user,positions:pos,openOrders:open,alerts:al,trades:hist}; }
async function lastScanOrThrow(user){ if(!user.lastAddress) throw new Error('Scan a token first: paste its contract address');
  return scanToken(user.lastAddress); }
export async function paperBuy(tgId,amountUsd){ const user=await ensureUser(tgId);
  if(user.killed) throw new Error('Kill switch ON. Send /unkill to resume paper trading.');
  const s=await lastScanOrThrow(user); await setLastScan(tgId,s);
  if(s.verdict==='AVOID') throw new Error('RugShield AVOID verdict — paper buy blocked. Score '+s.score+'/100');
  const f=buyFill(user.cash,amountUsd,s.priceUsd,s.liquidityUsd);
  await db.update(users).set({cash:f.cashAfter}).where(eq(users.tgId,tgId)).run();
  const pos=await db.select().from(positions).where(and(eq(positions.userId,tgId),eq(positions.chain,s.chain),eq(positions.address,s.address))).get();
  if(pos){ const qty=pos.qty+f.qty, avg=(pos.qty*pos.avgPrice+f.qty*f.execPrice)/qty;
    await db.update(positions).set({qty,avgPrice:avg}).where(eq(positions.id,pos.id)).run(); }
  else await db.insert(positions).values({userId:tgId,chain:s.chain,address:s.address,symbol:s.symbol,qty:f.qty,avgPrice:f.execPrice}).run();
  await db.insert(trades).values({userId:tgId,side:'buy',chain:s.chain,address:s.address,symbol:s.symbol,qty:f.qty,price:f.execPrice,amountUsd:Number(amountUsd),fee:f.fee}).run();
  return {scan:s,fill:f,cash:f.cashAfter}; }
export async function paperSell(tgId,pct){ const user=await ensureUser(tgId);
  if(user.killed) throw new Error('Kill switch ON. Send /unkill to resume paper trading.');
  const s=await lastScanOrThrow(user); await setLastScan(tgId,s);
  const pos=await db.select().from(positions).where(and(eq(positions.userId,tgId),eq(positions.chain,s.chain),eq(positions.address,s.address))).get();
  if(!pos||pos.qty<=0) throw new Error('No paper position in '+s.symbol);
  const f=sellFill(pos.qty,pct,s.priceUsd,s.liquidityUsd); const cash=user.cash+f.proceeds;
  await db.update(users).set({cash}).where(eq(users.tgId,tgId)).run();
  if(f.qtyAfter<=1e-12) await db.delete(positions).where(eq(positions.id,pos.id)).run();
  else await db.update(positions).set({qty:f.qtyAfter}).where(eq(positions.id,pos.id)).run();
  await db.insert(trades).values({userId:tgId,side:'sell',chain:s.chain,address:s.address,symbol:s.symbol,qty:f.qty,price:f.execPrice,amountUsd:f.proceeds,fee:f.fee}).run();
  return {scan:s,fill:f,cash}; }
export async function addLimit(tgId,side,targetPrice,value){ const user=await ensureUser(tgId);
  const s=await lastScanOrThrow(user);
  await db.insert(orders).values({userId:tgId,side,chain:s.chain,address:s.address,symbol:s.symbol,
    targetPrice:Number(targetPrice),amountUsd:side==='buy'?Number(value):null,pct:side==='sell'?Number(value):null,status:'open'}).run();
  return s; }
export async function addAlert(tgId,pct){ const user=await ensureUser(tgId); const s=await lastScanOrThrow(user);
  const target=s.priceUsd*(1+Number(pct)/100);
  await db.insert(alerts).values({userId:tgId,chain:s.chain,address:s.address,symbol:s.symbol,targetPrice:target,
    direction:Number(pct)>=0?'above':'below',status:'open'}).run(); return {scan:s,target}; }
export async function kill(tgId,on=true){ await ensureUser(tgId);
  await db.update(users).set({killed:on}).where(eq(users.tgId,tgId)).run();
  if(on){ const open=await db.select().from(orders).where(and(eq(orders.userId,tgId),eq(orders.status,'open'))).all();
    for(const o of open) await db.update(orders).set({status:'cancelled'}).where(eq(orders.id,o.id)).run();
    return open.length; } return 0; }
// Refresh: re-price last scan, fire due alerts, fill crossed limit orders (paper).
export async function refresh(tgId,notify){ const user=await ensureUser(tgId); const events=[];
  if(user.lastAddress){ const s=await scanToken(user.lastAddress); await setLastScan(tgId,s); events.push({type:'price',scan:s}); }
  const al=await db.select().from(alerts).where(and(eq(alerts.userId,tgId),eq(alerts.status,'open'))).all();
  for(const a of al){ const s=await scanToken(a.address);
    if((a.direction==='above'&&s.priceUsd>=a.targetPrice)||(a.direction==='below'&&s.priceUsd<=a.targetPrice)){
      await db.update(alerts).set({status:'fired'}).where(eq(alerts.id,a.id)).run();
      const msg=`🔔 Alert ${a.symbol}: ${s.priceUsd} crossed ${a.targetPrice}`; events.push({type:'alert',msg}); if(notify)await notify(msg); } }
  if(!user.killed){ const open=await db.select().from(orders).where(and(eq(orders.userId,tgId),eq(orders.status,'open'))).all();
    for(const o of open){ const s=await scanToken(o.address); await setLastScan(tgId,s);
      const crossed=o.side==='buy'?s.priceUsd<=o.targetPrice:s.priceUsd>=o.targetPrice;
      if(crossed){ try{ if(o.side==='buy')await paperBuy(tgId,o.amountUsd); else await paperSell(tgId,o.pct);
        await db.update(orders).set({status:'filled'}).where(eq(orders.id,o.id)).run();
        const msg=`✅ Paper limit ${o.side} filled: ${o.symbol}`; events.push({type:'order',msg}); if(notify)await notify(msg);
      }catch(e){ events.push({type:'order_error',msg:String(e.message||e)}); } } } }
  return {events,portfolio:await portfolio(tgId)}; }
