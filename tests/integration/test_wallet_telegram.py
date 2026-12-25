import unittest,time,hashlib,hmac,json
from urllib.parse import urlencode
from database.store import Store
from services.wallet.crypto import MnemonicCodec
from services.wallet.wallet import WalletService
from services.auth import AuthService
from services.portfolio.portfolio import PaperPortfolio
from workers.worker import Worker
from apps.api.app import Api
from apps.telegram.bot import TelegramCore
from shared.config import Settings
WORDS=[f"w{i}" for i in range(2048)]
def init_data(token,tid=42):
 pairs={"auth_date":str(int(time.time())),"user":json.dumps({"id":tid})}
 check="\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
 secret=hmac.new(b"WebAppData",token.encode(),hashlib.sha256).digest()
 pairs["hash"]=hmac.new(secret,check.encode(),hashlib.sha256).hexdigest()
 return urlencode(pairs)
class WalletTelegramAcceptance(unittest.TestCase):
 def setUp(self):
  self.store=Store(); self.codec=MnemonicCodec(WORDS)
  self.wallets=WalletService(self.store,"test-kek",self.codec)
  self.auth=AuthService(self.store,"123:test")
 def test_full_lifecycle(self):
  # 1 new user auth, 2 create wallet, 3 backup gate, 5/6/7 return same account/wallet/addresses
  login=self.auth.login(init_data("123:test")); uid=login["user_id"]
  created=self.wallets.create(uid); wid=created["wallet_id"]; phrase=created["recovery_phrase"]
  addrs={a["network"]:a["address"] for a in created["accounts"]}
  self.assertTrue(addrs["solana"] and addrs["bsc"]==addrs["ethereum"]==addrs["base"])
  self.assertIsNone(addrs["ton"])  # honest TON SDK blocker, not faked
  with self.assertRaises(PermissionError): self.wallets.signing_seed(uid,wid)  # live disabled pre-backup
  words=phrase.split()
  self.wallets.confirm_backup(uid,wid,{0:words[0],5:words[5],11:words[11]})
  self.assertIn("seed_hex",self.wallets.signing_seed(uid,wid))
  self.auth.logout(login["session"])
  with self.assertRaises(PermissionError): self.auth.require(login["session"])  # revoked
  login2=self.auth.login(init_data("123:test"))
  self.assertEqual(login2["user_id"],uid)
  restored=self.store.wallets_for(uid)
  self.assertEqual({a["network"]:a["address"] for a in restored[0]["accounts"]},addrs)
  # 12 independent restore in fresh store matches; duplicate import prevented in same store
  store2=Store(); user2=store2.upsert_user(99)
  imp=WalletService(store2,"test-kek",self.codec).import_phrase(user2["id"],phrase,expected_addresses={"solana":addrs["solana"],"bsc":addrs["bsc"]})
  self.assertEqual({a["network"]:a["address"] for a in imp["accounts"]},addrs)
  with self.assertRaises(ValueError): self.wallets.import_phrase(uid,phrase)  # duplicate, no overwrite
  # wrong phrase cannot silently restore
  bad=words.copy(); bad[-1]="w1" if bad[-1]!="w1" else "w2"
  with self.assertRaises(ValueError): self.wallets.import_phrase(uid," ".join(bad))
  # 13 no secrets in DB plaintext
  dump=" ".join(str(r) for t in ("wallets","audit","users") for r in self.store.db.execute(f"SELECT * FROM {t}"))
  self.assertNotIn(phrase,dump); self.assertNotIn(words[0]+" "+words[1],dump)
 def test_invalid_auth_and_watch_only(self):
  with self.assertRaises(PermissionError): self.auth.login("user=%7B%22id%22%3A1%7D&auth_date=1&hash=bad")
  uid=self.store.upsert_user(7)["id"]
  w=self.wallets.import_watch_only(uid,"bsc","0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf")
  with self.assertRaises(PermissionError): self.wallets.signing_seed(uid,w["wallet_id"])
 def test_paper_portfolio_worker_api_telegram(self):
  uid=self.store.upsert_user(42)["id"]; pf=PaperPortfolio(self.store)
  buy=pf.buy(uid,"solana","Mint111", "5","0.001",idempotency_key="k1")
  self.assertEqual(pf.buy(uid,"solana","Mint111","5","0.001",idempotency_key="k1"),buy)  # idempotent
  snap=pf.refresh(uid,{"solana:Mint111":"0.0008"})
  self.assertTrue(snap["trading"] and snap["trading"][0]["pnl_pct"].startswith("-"))
  worker=Worker(self.store,price_feed=lambda c,a:"0.0008")
  fired=worker.check_alerts(uid); self.assertTrue(fired)
  self.store.enqueue("alerts",{"user_id":uid},"job1"); self.store.enqueue("alerts",{"user_id":uid},"job1")
  self.assertEqual(len(self.store.pending_jobs()),1)
  settings=Settings(telegram_bot_token="123:test")
  api=Api(self.store,settings,self.wallets,pf)
  self.assertEqual(api.handle("GET","/health")[0],200)
  status,login=api.handle("POST","/auth/telegram",body={"init_data":init_data("123:test")})
  self.assertEqual(status,200)
  status,me=api.handle("GET","/me",{"authorization":"Bearer "+login["session"]})
  self.assertEqual(status,200); self.assertNotIn("encrypted_blob",json.dumps(me))
  core=TelegramCore(self.store,settings,pf)
  self.assertIn("RugShield",core.handle(42,"/start")["text"])
  self.assertIn("Never send",core.handle(42,"seed phrase is alpha bravo charlie delta echo")["text"])
  self.assertIn("Kill switch",core.handle(42,"/kill")["text"])
if __name__=="__main__": unittest.main()
