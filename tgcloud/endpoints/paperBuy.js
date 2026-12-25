import { EndpointError } from 'sdk';
import { paperBuy } from '../lib/service.js';
export default async function(input,ctx){ try{ return await paperBuy(ctx.initData.user.id,Number(input?.amountUsd)); }
  catch(e){ throw new EndpointError(e.message||'Paper buy failed',{code:'PAPER_BUY_FAILED'}); } }
