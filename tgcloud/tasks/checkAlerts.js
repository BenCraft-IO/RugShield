import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { alerts, orders } from '../schema.js';
import { refresh } from '../lib/service.js';
// Scheduled: fire due alerts / fill crossed paper limit orders, notify user.
export default async function(){
  const openAlerts=await db.select().from(alerts).where(eq(alerts.status,'open')).all();
  const openOrders=await db.select().from(orders).where(eq(orders.status,'open')).all();
  const userIds=[...new Set([...openAlerts,...openOrders].map(x=>x.userId))];
  for(const uid of userIds){ try{ await refresh(uid,async t=>api.sendMessage({chat_id:uid,text:t})); }catch(e){ console.log('checkAlerts',uid,e.message); } }
}
