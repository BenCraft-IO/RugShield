from __future__ import annotations
from dataclasses import dataclass, field
from decimal import Decimal
from enum import Enum
import time, uuid

NETWORKS={
 "solana":{"chain_id":"solana","native":"SOL","decimals":9,"explorer":"https://solscan.io"},
 "bsc":{"chain_id":"56","native":"BNB","decimals":18,"explorer":"https://bscscan.com"},
 "ethereum":{"chain_id":"1","native":"ETH","decimals":18,"explorer":"https://etherscan.io"},
 "base":{"chain_id":"8453","native":"ETH","decimals":18,"explorer":"https://basescan.org"},
 "ton":{"chain_id":"ton","native":"TON","decimals":9,"explorer":"https://tonviewer.com"},
}
def validate_network(n):
 if n not in NETWORKS: raise ValueError(f"unknown_network:{n}")
 return n
@dataclass(frozen=True)
class TokenId:
 chain_id:str; address:str
 def __post_init__(self):
  validate_network(self.chain_id)
  if not self.address or len(self.address)>128: raise ValueError("bad_token_address")
  if self.chain_id in ("bsc","ethereum","base") and not (self.address.startswith("0x") and len(self.address)==42):
   raise ValueError("bad_evm_address")
 @property
 def key(self): return f"{self.chain_id}:{self.address}"
@dataclass(frozen=True)
class Money:
 base_units:int; decimals:int; symbol:str=""
 def __post_init__(self):
  if not isinstance(self.base_units,int) or isinstance(self.base_units,bool): raise TypeError("base_units_must_be_int")
  if self.base_units<0: raise ValueError("negative_amount")
  if not (0<=self.decimals<=36): raise ValueError("bad_decimals")
 @classmethod
 def from_decimal(cls,amount,decimals,symbol=""):
  d=Decimal(str(amount)); scaled=d*(Decimal(10)**decimals)
  if scaled!=scaled.to_integral_value(): raise ValueError("amount_precision_loss")
  return cls(int(scaled),decimals,symbol)
 def to_decimal(self): return Decimal(self.base_units)/(Decimal(10)**self.decimals)
class TxState(str,Enum):
 CREATED="CREATED"; VALIDATING="VALIDATING"; QUOTING="QUOTING"; SIMULATING="SIMULATING"; AWAITING_APPROVAL="AWAITING_APPROVAL"; SIGNING="SIGNING"; SUBMITTED="SUBMITTED"; CONFIRMED="CONFIRMED"; FAILED="FAILED"; EXPIRED="EXPIRED"; RECONCILIATION_REQUIRED="RECONCILIATION_REQUIRED"
class CrossChainState(str,Enum):
 CREATED="CREATED"; QUOTED="QUOTED"; AWAITING_APPROVAL="AWAITING_APPROVAL"; SOURCE_SUBMITTED="SOURCE_SUBMITTED"; SOURCE_CONFIRMED="SOURCE_CONFIRMED"; DESTINATION_PENDING="DESTINATION_PENDING"; COMPLETED="COMPLETED"; FAILED="FAILED"; REFUND_PENDING="REFUND_PENDING"; REFUNDED="REFUNDED"; UNKNOWN_REQUIRES_RECONCILIATION="UNKNOWN_REQUIRES_RECONCILIATION"
@dataclass
class Quote:
 provider:str; token_in:TokenId; token_out:TokenId; amount_in:Money; amount_out:Money; min_amount_out:Money
 fee_usd:Decimal=Decimal("0"); gas_usd:Decimal=Decimal("0"); price_impact_pct:Decimal=Decimal("0")
 route:list=field(default_factory=list); expires_at:float=field(default_factory=lambda:time.time()+30)
 raw:dict=field(default_factory=dict); paper:bool=False
 @property
 def expired(self): return time.time()>=self.expires_at
 def net_value_usd(self,out_price_usd):
  return self.amount_out.to_decimal()*Decimal(str(out_price_usd))-self.fee_usd-self.gas_usd
@dataclass
class Order:
 user_id:str; token:TokenId; kind:str; trigger_price:Decimal; amount:Money|None=None; sell_pct:Decimal|None=None
 id:str=field(default_factory=lambda:uuid.uuid4().hex); status:str="open"; expires_at:float|None=None; idempotency_key:str=field(default_factory=lambda:uuid.uuid4().hex)
 def __post_init__(self):
  if self.kind not in ("limit_buy","limit_sell","dca","take_profit","stop_loss","trailing"): raise ValueError("bad_order_kind")
