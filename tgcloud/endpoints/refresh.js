import { refresh } from '../lib/service.js';
export default async function(input,ctx){ return refresh(ctx.initData.user.id,null); }
