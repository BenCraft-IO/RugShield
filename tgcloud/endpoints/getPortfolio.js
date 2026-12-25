import { portfolio } from '../lib/service.js';
export default async function(input,ctx){ return portfolio(ctx.initData.user.id); }
