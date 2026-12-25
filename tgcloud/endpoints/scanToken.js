import { EndpointError } from 'sdk';
import { scanToken } from '../lib/dex.js';
import { setLastScan } from '../lib/service.js';
import { isTokenAddress } from '../lib/paper.js';
export default async function(input,ctx){ const q=String(input?.address||'').trim();
  if(!isTokenAddress(q)) throw new EndpointError('Paste a valid token contract address',{code:'BAD_ADDRESS'});
  try{ const s=await scanToken(q); await setLastScan(ctx.initData.user.id,s); return s; }
  catch(e){ throw new EndpointError(e.message||'Scan failed',{code:'SCAN_FAILED'}); } }
