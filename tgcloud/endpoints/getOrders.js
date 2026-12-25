import { portfolio } from '../lib/service.js';
export default async function(input,ctx){ const p=await portfolio(ctx.initData.user.id);
  return {openOrders:p.openOrders,alerts:p.alerts,trades:p.trades}; }
