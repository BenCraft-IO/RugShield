import { EndpointError } from 'sdk';
import { paperSell } from '../lib/service.js';
export default async function(input,ctx){ try{ return await paperSell(ctx.initData.user.id,Number(input?.pct)); }
  catch(e){ throw new EndpointError(e.message||'Paper sell failed',{code:'PAPER_SELL_FAILED'}); } }
