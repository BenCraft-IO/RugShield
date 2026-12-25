"""SQLite persistence (local/dev + paper). Production: Postgres via DATABASE_URL + migrations in database/migrations.
Secrets: only encrypted blobs are stored; never seed phrases or plaintext keys."""
import sqlite3, json, time, uuid, hashlib
SCHEMA="""
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, telegram_id INTEGER UNIQUE NOT NULL, created_at REAL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT, expires_at REAL, revoked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS wallets(id TEXT PRIMARY KEY, user_id TEXT, kind TEXT, backup_confirmed INTEGER DEFAULT 0,
 encrypted_blob TEXT, watch_only INTEGER DEFAULT 0, created_at REAL);
CREATE TABLE IF NOT EXISTS wallet_accounts(wallet_id TEXT, network TEXT, address TEXT, derivation_path TEXT,
 account_index INTEGER DEFAULT 0, status TEXT DEFAULT 'ok', PRIMARY KEY(wallet_id,network,account_index));
CREATE UNIQUE INDEX IF NOT EXISTS ux_account_addr ON wallet_accounts(network,address) WHERE address IS NOT NULL;
CREATE TABLE IF NOT EXISTS settings(user_id TEXT PRIMARY KEY, json TEXT);
CREATE TABLE IF NOT EXISTS positions(id TEXT PRIMARY KEY, user_id TEXT, chain_id TEXT, address TEXT, qty_base INTEGER,
 decimals INTEGER, cost_usd TEXT, entry_price TEXT, status TEXT DEFAULT 'open', created_at REAL);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, user_id TEXT, chain_id TEXT, address TEXT, kind TEXT,
 trigger_price TEXT, amount_base INTEGER, sell_pct TEXT, status TEXT DEFAULT 'open', expires_at REAL,
 idempotency_key TEXT UNIQUE, created_at REAL);
CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY, user_id TEXT, kind TEXT, chain_id TEXT, address TEXT,
 amount_base INTEGER, fee_usd TEXT, pnl_usd TEXT, ref TEXT, created_at REAL);
CREATE TABLE IF NOT EXISTS alerts(id TEXT PRIMARY KEY, user_id TEXT, chain_id TEXT, address TEXT, kind TEXT,
 threshold_pct TEXT, reference_price TEXT, fired INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS idempotency(key TEXT PRIMARY KEY, result TEXT, created_at REAL);
CREATE TABLE IF NOT EXISTS transactions(id TEXT PRIMARY KEY, user_id TEXT, chain_id TEXT, state TEXT, tx_hash TEXT,
 params_hash TEXT, created_at REAL, updated_at REAL);
CREATE TABLE IF NOT EXISTS approvals(id TEXT PRIMARY KEY, user_id TEXT, params_hash TEXT, expires_at REAL, used INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS cross_chain(id TEXT PRIMARY KEY, user_id TEXT, state TEXT, src TEXT, dst TEXT, created_at REAL, updated_at REAL);
CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY, user_id TEXT, action TEXT, detail TEXT, created_at REAL);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, kind TEXT, payload TEXT, status TEXT DEFAULT 'pending',
 idempotency_key TEXT UNIQUE, attempts INTEGER DEFAULT 0, created_at REAL);
"""
class Store:
 def __init__(self,path=":memory:"):
  self.db=sqlite3.connect(path); self.db.row_factory=sqlite3.Row; self.db.executescript(SCHEMA); self.db.commit()
 def _x(self,sql,args=()):
  cur=self.db.execute(sql,args); self.db.commit(); return cur
 def audit(self,user_id,action,detail=""):
  self._x("INSERT INTO audit VALUES(?,?,?,?,?)",(uuid.uuid4().hex,user_id,action,str(detail)[:500],time.time()))
 # users/sessions
 def upsert_user(self,telegram_id):
  row=self.db.execute("SELECT * FROM users WHERE telegram_id=?",(telegram_id,)).fetchone()
  if row: return dict(row)
  uid=uuid.uuid4().hex; self._x("INSERT INTO users VALUES(?,?,?)",(uid,int(telegram_id),time.time()))
  return {"id":uid,"telegram_id":int(telegram_id)}
 def create_session(self,user_id,ttl=86400):
  token=uuid.uuid4().hex+uuid.uuid4().hex
  self._x("INSERT INTO sessions VALUES(?,?,?,0)",(hashlib.sha256(token.encode()).hexdigest(),user_id,time.time()+ttl))
  return token
 def session_user(self,token):
  if not token: return None
  r=self.db.execute("SELECT * FROM sessions WHERE token_hash=?",(hashlib.sha256(token.encode()).hexdigest(),)).fetchone()
  if not r or r["revoked"] or r["expires_at"]<time.time(): return None
  return r["user_id"]
 def revoke_session(self,token):
  self._x("UPDATE sessions SET revoked=1 WHERE token_hash=?",(hashlib.sha256(token.encode()).hexdigest(),))
 # wallets
 def add_wallet(self,user_id,kind,encrypted_blob,accounts,watch_only=False):
  for a in accounts:
   if a.get("address"):
    dup=self.db.execute("SELECT wallet_id FROM wallet_accounts WHERE network=? AND address=?",(a["network"],a["address"])).fetchone()
    if dup: raise ValueError("duplicate_wallet_import")
  wid=uuid.uuid4().hex
  self._x("INSERT INTO wallets VALUES(?,?,?,?,?,?,?)",(wid,user_id,kind,0,json.dumps(encrypted_blob) if encrypted_blob else None,1 if watch_only else 0,time.time()))
  for a in accounts:
   self._x("INSERT INTO wallet_accounts VALUES(?,?,?,?,?,?)",(wid,a["network"],a.get("address"),a.get("derivation_path"),a.get("account_index",0),a.get("status","ok")))
  self.audit(user_id,"wallet_created",wid); return wid
 def wallets_for(self,user_id):
  out=[]
  for w in self.db.execute("SELECT * FROM wallets WHERE user_id=?",(user_id,)):
   d=dict(w); d.pop("encrypted_blob",None)
   d["accounts"]=[dict(a) for a in self.db.execute("SELECT * FROM wallet_accounts WHERE wallet_id=?",(w["id"],))]
   out.append(d)
  return out
 def wallet_blob(self,wid):
  r=self.db.execute("SELECT encrypted_blob FROM wallets WHERE id=?",(wid,)).fetchone()
  return json.loads(r["encrypted_blob"]) if r and r["encrypted_blob"] else None
 def set_backup_confirmed(self,wid): self._x("UPDATE wallets SET backup_confirmed=1 WHERE id=?",(wid,))
 def wallet(self,wid):
  r=self.db.execute("SELECT * FROM wallets WHERE id=?",(wid,)).fetchone(); return dict(r) if r else None
 # settings/portfolio
 def set_settings(self,user_id,obj): self._x("INSERT OR REPLACE INTO settings VALUES(?,?)",(user_id,json.dumps(obj)))
 def get_settings(self,user_id):
  r=self.db.execute("SELECT json FROM settings WHERE user_id=?",(user_id,)).fetchone()
  return json.loads(r["json"]) if r else {}
 def add_ledger(self,user_id,kind,chain_id,address,amount_base,fee_usd="0",pnl_usd="0",ref=""):
  self._x("INSERT INTO ledger VALUES(?,?,?,?,?,?,?,?,?,?)",(uuid.uuid4().hex,user_id,kind,chain_id,address,int(amount_base),str(fee_usd),str(pnl_usd),ref,time.time()))
 def ledger(self,user_id): return [dict(r) for r in self.db.execute("SELECT * FROM ledger WHERE user_id=? ORDER BY created_at",(user_id,))]
 def add_position(self,user_id,chain_id,address,qty_base,decimals,cost_usd,entry_price):
  pid=uuid.uuid4().hex
  self._x("INSERT INTO positions VALUES(?,?,?,?,?,?,?,?,?,?)",(pid,user_id,chain_id,address,int(qty_base),decimals,str(cost_usd),str(entry_price),"open",time.time())); return pid
 def positions(self,user_id): return [dict(r) for r in self.db.execute("SELECT * FROM positions WHERE user_id=? AND status='open'",(user_id,))]
 def close_position(self,pid): self._x("UPDATE positions SET status='closed' WHERE id=?",(pid,))
 def add_order(self,order):
  ex=self.db.execute("SELECT id FROM orders WHERE idempotency_key=?",(order.idempotency_key,)).fetchone()
  if ex: return ex["id"]
  self._x("INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",(order.id,order.user_id,order.token.chain_id,order.token.address,order.kind,str(order.trigger_price),order.amount.base_units if order.amount else None,str(order.sell_pct) if order.sell_pct is not None else None,order.status,order.expires_at,order.idempotency_key,time.time()))
  return order.id
 def open_orders(self,user_id): return [dict(r) for r in self.db.execute("SELECT * FROM orders WHERE user_id=? AND status='open'",(user_id,))]
 def cancel_order(self,oid): self._x("UPDATE orders SET status='cancelled' WHERE id=?",(oid,))
 def add_alert(self,user_id,chain_id,address,kind,threshold_pct,reference_price):
  aid=uuid.uuid4().hex; self._x("INSERT INTO alerts VALUES(?,?,?,?,?,?,?,0)",(aid,user_id,chain_id,address,kind,str(threshold_pct),str(reference_price))); return aid
 def alerts(self,user_id): return [dict(r) for r in self.db.execute("SELECT * FROM alerts WHERE user_id=? AND fired=0",(user_id,))]
 def fire_alert(self,aid): self._x("UPDATE alerts SET fired=1 WHERE id=?",(aid,))
 # idempotency/jobs/tx/approvals/cross-chain
 def idempotent(self,key,fn):
  r=self.db.execute("SELECT result FROM idempotency WHERE key=?",(key,)).fetchone()
  if r: return json.loads(r["result"])
  result=fn(); self._x("INSERT INTO idempotency VALUES(?,?,?)",(key,json.dumps(result),time.time())); return result
 def enqueue(self,kind,payload,idempotency_key):
  ex=self.db.execute("SELECT id FROM jobs WHERE idempotency_key=?",(idempotency_key,)).fetchone()
  if ex: return ex["id"]
  jid=uuid.uuid4().hex; self._x("INSERT INTO jobs VALUES(?,?,?,?,?,0,?)",(jid,kind,json.dumps(payload),"pending",idempotency_key,time.time())); return jid
 def pending_jobs(self): return [dict(r) for r in self.db.execute("SELECT * FROM jobs WHERE status='pending' ORDER BY created_at")]
 def finish_job(self,jid,status="done"): self._x("UPDATE jobs SET status=?,attempts=attempts+1 WHERE id=?",(status,jid))
 def add_tx(self,user_id,chain_id,state,params_hash):
  tid=uuid.uuid4().hex; self._x("INSERT INTO transactions VALUES(?,?,?,?,NULL,?,?,?)",(tid,user_id,chain_id,state,params_hash,time.time(),time.time())); return tid
 def set_tx(self,tid,state,tx_hash=None):
  self._x("UPDATE transactions SET state=?,tx_hash=COALESCE(?,tx_hash),updated_at=? WHERE id=?",(state,tx_hash,time.time(),tid))
 def add_approval(self,user_id,params_hash,ttl=300):
  aid=uuid.uuid4().hex; self._x("INSERT INTO approvals VALUES(?,?,?,?,0)",(aid,user_id,params_hash,time.time()+ttl)); return aid
 def use_approval(self,aid,params_hash):
  r=self.db.execute("SELECT * FROM approvals WHERE id=?",(aid,)).fetchone()
  if not r or r["used"] or r["expires_at"]<time.time() or r["params_hash"]!=params_hash: raise PermissionError("approval_invalid")
  self._x("UPDATE approvals SET used=1 WHERE id=?",(aid,)); return True
 def add_cross_chain(self,user_id,src,dst):
  cid=uuid.uuid4().hex; self._x("INSERT INTO cross_chain VALUES(?,?,?,?,?,?,?)",(cid,user_id,"CREATED",src,dst,time.time(),time.time())); return cid
 def set_cross_chain(self,cid,state): self._x("UPDATE cross_chain SET state=?,updated_at=? WHERE id=?",(state,time.time(),cid))
 def cross_chain(self,cid):
  r=self.db.execute("SELECT * FROM cross_chain WHERE id=?",(cid,)).fetchone(); return dict(r) if r else None
