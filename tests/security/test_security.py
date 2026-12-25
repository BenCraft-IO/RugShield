import unittest
from database.store import Store
from services.wallet.crypto import MnemonicCodec
from services.wallet.wallet import WalletService
from services.signer.signer import Signer,params_hash
from shared.config import Settings
from shared.policies.policy import TradingPolicy
from adapters.evm.adapter import EvmAdapter
from adapters.ton.adapter import TonAdapter
from adapters.base import AdapterUnavailable
WORDS=[f"w{i}" for i in range(2048)]
class Security(unittest.TestCase):
 def setUp(self):
  self.store=Store(); self.uid=self.store.upsert_user(1)["id"]
  self.wallets=WalletService(self.store,"kek",MnemonicCodec(WORDS))
  created=self.wallets.create(self.uid); self.wid=created["wallet_id"]
  words=created["recovery_phrase"].split(); self.wallets.confirm_backup(self.uid,self.wid,{0:words[0]})
 def test_mainnet_off_default(self):
  signer=Signer(self.store,self.wallets,Settings(mode="paper",mainnet_signing=False,kek="kek"))
  with self.assertRaises(PermissionError):
   signer.authorize(self.uid,self.wid,{"network":"solana","value_usd":"1"})
 def test_approval_bound_to_params(self):
  settings=Settings(mode="manual",mainnet_signing=True,kek="kek")
  signer=Signer(self.store,self.wallets,settings,TradingPolicy(mode="manual"))
  params={"network":"solana","provider":"jupiter","value_usd":"1","slippage_pct":"1","price_impact_pct":"1"}
  aid=self.store.add_approval(self.uid,params_hash(params))
  changed=dict(params,value_usd="2")
  with self.assertRaises(PermissionError): signer.authorize(self.uid,self.wid,changed,aid)
  self.assertIn("seed_hex",signer.authorize(self.uid,self.wid,params,aid))
  with self.assertRaises(PermissionError): signer.authorize(self.uid,self.wid,params,aid)  # replay
 def test_kill_switch_cancels_orders(self):
  from services.portfolio.portfolio import PaperPortfolio
  PaperPortfolio(self.store).add_order(self.uid,"solana","Mint","limit_buy","0.001",amount_base=1000)
  signer=Signer(self.store,self.wallets,Settings(kek="kek"))
  out=signer.kill(self.uid); self.assertEqual(len(out["cancelled_orders"]),1)
  self.assertEqual(self.store.open_orders(self.uid),[])
 def test_adapter_blockers_no_fake(self):
  with self.assertRaises(AdapterUnavailable): EvmAdapter("bsc").get_quote(None,None,None)
  with self.assertRaises(AdapterUnavailable): TonAdapter().build_transaction()
  with self.assertRaises(PermissionError): EvmAdapter("base").execute_transaction()
if __name__=="__main__": unittest.main()
