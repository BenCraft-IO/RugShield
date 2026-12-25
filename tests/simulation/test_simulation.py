import unittest
from database.store import Store
from services.portfolio.portfolio import PaperPortfolio
from engine.execution.lifecycle import TxLifecycle
from engine.cross_chain.machine import CrossChainMachine
class Simulation(unittest.TestCase):
 def test_buy_sell_failed_expired_duplicate(self):
  store=Store(); uid=store.upsert_user(1)["id"]; pf=PaperPortfolio(store)
  buy=pf.buy(uid,"solana","Mint","5","0.001",idempotency_key="dup")
  self.assertEqual(pf.buy(uid,"solana","Mint","5","0.001",idempotency_key="dup"),buy)
  sell=pf.sell(uid,buy["position_id"],"0.002","50"); self.assertIn("pnl_usd",sell)
  with self.assertRaises(ValueError): pf.buy(uid,"solana","Mint","0","0.001")
  lc=TxLifecycle(store); tid=lc.create(uid,"solana","hash")
  for s in ("VALIDATING","QUOTING","EXPIRED"): lc.transition(tid,s)
  self.assertTrue(lc.retry_allowed(tid))
  tid2=lc.create(uid,"solana","hash2")
  for s in ("VALIDATING","QUOTING","SIMULATING","AWAITING_APPROVAL","SIGNING","SUBMITTED"): lc.transition(tid2,s)
  self.assertFalse(lc.retry_allowed(tid2))  # ambiguous submission: no blind retry
  lc.transition(tid2,"RECONCILIATION_REQUIRED"); lc.transition(tid2,"CONFIRMED")
 def test_cross_chain_states(self):
  store=Store(); uid=store.upsert_user(1)["id"]; m=CrossChainMachine(store)
  cid=m.create(uid,"solana","base")
  for s in ("QUOTED","AWAITING_APPROVAL","SOURCE_SUBMITTED","SOURCE_CONFIRMED","DESTINATION_PENDING","COMPLETED"):
   m.transition(cid,s)
  with self.assertRaises(ValueError): m.transition(cid,"FAILED")
  cid2=m.create(uid,"ethereum","bsc")
  for s in ("QUOTED","AWAITING_APPROVAL","SOURCE_SUBMITTED","UNKNOWN_REQUIRES_RECONCILIATION","REFUNDED"):
   m.transition(cid2,s)
if __name__=="__main__": unittest.main()
