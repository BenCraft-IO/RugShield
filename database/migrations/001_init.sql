-- RugShield Postgres schema. Amounts: integer base units / NUMERIC valuations, never float.
CREATE TABLE users(id UUID PRIMARY KEY, telegram_id BIGINT UNIQUE NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY, user_id UUID REFERENCES users(id), expires_at TIMESTAMPTZ, revoked BOOLEAN DEFAULT false);
CREATE TABLE wallets(id UUID PRIMARY KEY, user_id UUID REFERENCES users(id), kind TEXT, backup_confirmed BOOLEAN DEFAULT false,
 encrypted_blob JSONB, watch_only BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE wallet_accounts(wallet_id UUID REFERENCES wallets(id), network TEXT, address TEXT, derivation_path TEXT,
 account_index INT DEFAULT 0, status TEXT DEFAULT 'ok', PRIMARY KEY(wallet_id,network,account_index));
CREATE UNIQUE INDEX ux_account_addr ON wallet_accounts(network,address) WHERE address IS NOT NULL;
CREATE TABLE networks(chain_id TEXT PRIMARY KEY, native TEXT, decimals INT);
CREATE TABLE tokens(chain_id TEXT, address TEXT, symbol TEXT, decimals INT, PRIMARY KEY(chain_id,address));
CREATE TABLE providers(name TEXT PRIMARY KEY, network TEXT, enabled BOOLEAN DEFAULT true);
CREATE TABLE quotes(id UUID PRIMARY KEY, provider TEXT, chain_id TEXT, token_in TEXT, token_out TEXT,
 amount_in_base NUMERIC(78,0), amount_out_base NUMERIC(78,0), min_out_base NUMERIC(78,0), expires_at TIMESTAMPTZ, raw JSONB);
CREATE TABLE swap_requests(id UUID PRIMARY KEY, user_id UUID, quote_id UUID, state TEXT, idempotency_key TEXT UNIQUE, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE swap_executions(id UUID PRIMARY KEY, request_id UUID, tx_hash TEXT, actual_out_base NUMERIC(78,0), fee_usd NUMERIC, status TEXT);
CREATE TABLE cross_chain_transfers(id UUID PRIMARY KEY, user_id UUID, state TEXT, src TEXT, dst TEXT, created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE transactions(id UUID PRIMARY KEY, user_id UUID, chain_id TEXT, state TEXT, tx_hash TEXT, params_hash TEXT, created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE approvals(id UUID PRIMARY KEY, user_id UUID, params_hash TEXT, expires_at TIMESTAMPTZ, used BOOLEAN DEFAULT false);
CREATE TABLE risk_assessments(id UUID PRIMARY KEY, chain_id TEXT, address TEXT, category TEXT, action TEXT, indicators JSONB, evidence JSONB, confidence NUMERIC, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE orders(id UUID PRIMARY KEY, user_id UUID, chain_id TEXT, address TEXT, kind TEXT, trigger_price NUMERIC,
 amount_base NUMERIC(78,0), sell_pct NUMERIC, status TEXT DEFAULT 'open', expires_at TIMESTAMPTZ, idempotency_key TEXT UNIQUE, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE positions(id UUID PRIMARY KEY, user_id UUID, chain_id TEXT, address TEXT, qty_base NUMERIC(78,0), decimals INT,
 cost_usd NUMERIC, entry_price NUMERIC, status TEXT DEFAULT 'open', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE ledger_entries(id UUID PRIMARY KEY, user_id UUID, kind TEXT, chain_id TEXT, address TEXT,
 amount_base NUMERIC(78,0), fee_usd NUMERIC, pnl_usd NUMERIC, ref TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE audit_logs(id UUID PRIMARY KEY, user_id UUID, action TEXT, detail TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE jobs(id UUID PRIMARY KEY, kind TEXT, payload JSONB, status TEXT DEFAULT 'pending', idempotency_key TEXT UNIQUE, attempts INT DEFAULT 0, created_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX ix_orders_user_status ON orders(user_id,status);
CREATE INDEX ix_positions_user_status ON positions(user_id,status);
CREATE INDEX ix_tx_user_state ON transactions(user_id,state);
