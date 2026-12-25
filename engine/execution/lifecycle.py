"""Unified tx lifecycle + idempotency + no blind retry after ambiguous submission."""
from shared.schemas.core import TxState as S
TRANSITIONS={S.CREATED:{S.VALIDATING,S.FAILED},S.VALIDATING:{S.QUOTING,S.FAILED},S.QUOTING:{S.SIMULATING,S.EXPIRED,S.FAILED},
 S.SIMULATING:{S.AWAITING_APPROVAL,S.FAILED},S.AWAITING_APPROVAL:{S.SIGNING,S.EXPIRED,S.FAILED},
 S.SIGNING:{S.SUBMITTED,S.FAILED},S.SUBMITTED:{S.CONFIRMED,S.FAILED,S.RECONCILIATION_REQUIRED},
 S.RECONCILIATION_REQUIRED:{S.CONFIRMED,S.FAILED},S.CONFIRMED:set(),S.FAILED:set(),S.EXPIRED:set()}
class TxLifecycle:
 def __init__(self,store): self.store=store; self.states={}
 def create(self,user_id,chain_id,params_hash):
  tid=self.store.add_tx(user_id,chain_id,S.CREATED.value,params_hash); self.states[tid]=S.CREATED; return tid
 def transition(self,tid,new,tx_hash=None):
  cur=self.states.get(tid,S.CREATED); new=S(new)
  if new not in TRANSITIONS[cur]: raise ValueError(f"invalid_tx_transition:{cur}->{new}")
  self.states[tid]=new; self.store.set_tx(tid,new.value,tx_hash); return new.value
 def retry_allowed(self,tid):
  return self.states.get(tid) in (S.FAILED,S.EXPIRED)  # never SUBMITTED/ambiguous
