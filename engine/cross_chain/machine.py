"""Cross-chain state machine. Source tx != completed swap. Recovery/reconciliation states mandatory."""
from shared.schemas.core import CrossChainState as S
TRANSITIONS={S.CREATED:{S.QUOTED,S.FAILED},S.QUOTED:{S.AWAITING_APPROVAL,S.FAILED,S.CREATED},
 S.AWAITING_APPROVAL:{S.SOURCE_SUBMITTED,S.FAILED},S.SOURCE_SUBMITTED:{S.SOURCE_CONFIRMED,S.FAILED,S.UNKNOWN_REQUIRES_RECONCILIATION},
 S.SOURCE_CONFIRMED:{S.DESTINATION_PENDING,S.REFUND_PENDING,S.UNKNOWN_REQUIRES_RECONCILIATION},
 S.DESTINATION_PENDING:{S.COMPLETED,S.REFUND_PENDING,S.UNKNOWN_REQUIRES_RECONCILIATION},
 S.REFUND_PENDING:{S.REFUNDED,S.UNKNOWN_REQUIRES_RECONCILIATION},
 S.UNKNOWN_REQUIRES_RECONCILIATION:{S.COMPLETED,S.REFUNDED,S.FAILED,S.DESTINATION_PENDING},
 S.COMPLETED:set(),S.FAILED:set(),S.REFUNDED:set()}
class CrossChainMachine:
 def __init__(self,store): self.store=store
 def create(self,user_id,src,dst): return self.store.add_cross_chain(user_id,src,dst)
 def transition(self,cid,new_state):
  cur=S(self.store.cross_chain(cid)["state"]); new=S(new_state)
  if new not in TRANSITIONS[cur]: raise ValueError(f"invalid_transition:{cur}->{new}")
  self.store.set_cross_chain(cid,new.value); return new.value
