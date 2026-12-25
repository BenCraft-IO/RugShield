"""Isolated signer: policy + approval-bound authorization. Mainnet OFF by default.
Telegram auth alone never authorizes signing/export/withdraw."""
import hashlib,hmac,json
from shared.policies.policy import TradingPolicy
def params_hash(params): return hashlib.sha256(json.dumps(params,sort_keys=True,default=str).encode()).hexdigest()
class Signer:
 def __init__(self,store,wallet_service,settings,policy=None):
  self.store=store; self.wallets=wallet_service; self.settings=settings; self.policy=policy or TradingPolicy()
 def authorize(self,user_id,wallet_id,params,approval_id=None):
  if self.policy.kill_switch: raise PermissionError("kill_switch_on")
  self.settings.require_live()  # mode + mainnet flag + KEK
  w=self.store.wallet(wallet_id)
  if not w or w["user_id"]!=user_id: raise PermissionError("wallet_not_found")
  if w["watch_only"]: raise PermissionError("watch_only_no_signing")
  if not w["backup_confirmed"]: raise PermissionError("backup_not_confirmed")
  self.policy.backup_confirmed=True
  self.policy.check(params["network"],params.get("provider",""),params.get("value_usd","0"),
    params.get("slippage_pct","0"),params.get("price_impact_pct","0"),
    params.get("spent_today_usd","0"),params.get("open_exposure_usd","0"))
  if self.settings.mode=="manual":
   if not approval_id: raise PermissionError("approval_required")
   self.store.use_approval(approval_id,params_hash(params))
  elif self.settings.mode=="policy_auto" and not self.policy.auto_enabled:
   raise PermissionError("auto_not_enabled")
  return self.wallets.signing_seed(user_id,wallet_id)
 def kill(self,user_id):
  self.policy.kill_switch=True
  cancelled=[]
  for o in self.store.open_orders(user_id):
   self.store.cancel_order(o["id"]); cancelled.append(o["id"])
  self.store.audit(user_id,"kill_switch",",".join(cancelled))
  return {"kill_switch":True,"cancelled_orders":cancelled,
          "note":"Submitted on-chain txs are monitored, never claimed cancelled without chain confirmation."}
