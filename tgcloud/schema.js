import { table, integer, text, real, boolean, sql } from 'sdk/db';
export const users = table('users', {
  tgId: integer('tg_id').primaryKey(), cash: real('cash').notNull().default(10000),
  killed: boolean('killed').default(false), lastChain: text('last_chain'), lastAddress: text('last_address'),
  lastSymbol: text('last_symbol'), lastPrice: real('last_price'), lastLiquidity: real('last_liquidity'),
  created: integer('created_at',{mode:'timestamp'}).default(sql`(unixepoch())`) });
export const positions = table('positions', {
  id: integer('id').primaryKey({autoIncrement:true}), userId: integer('user_id').notNull(),
  chain: text('chain').notNull(), address: text('address').notNull(), symbol: text('symbol'),
  qty: real('qty').notNull(), avgPrice: real('avg_price').notNull() });
export const orders = table('orders', {
  id: integer('id').primaryKey({autoIncrement:true}), userId: integer('user_id').notNull(),
  side: text('side').notNull(), chain: text('chain').notNull(), address: text('address').notNull(),
  symbol: text('symbol'), targetPrice: real('target_price').notNull(), amountUsd: real('amount_usd'),
  pct: real('pct'), status: text('status').notNull().default('open'),
  created: integer('created_at',{mode:'timestamp'}).default(sql`(unixepoch())`) });
export const alerts = table('alerts', {
  id: integer('id').primaryKey({autoIncrement:true}), userId: integer('user_id').notNull(),
  chain: text('chain').notNull(), address: text('address').notNull(), symbol: text('symbol'),
  targetPrice: real('target_price').notNull(), direction: text('direction').notNull(), status: text('status').notNull().default('open') });
export const trades = table('trades', {
  id: integer('id').primaryKey({autoIncrement:true}), userId: integer('user_id').notNull(),
  side: text('side').notNull(), chain: text('chain'), address: text('address'), symbol: text('symbol'),
  qty: real('qty'), price: real('price'), amountUsd: real('amount_usd'), fee: real('fee'),
  created: integer('created_at',{mode:'timestamp'}).default(sql`(unixepoch())`) });
