"""Best-execution quote comparison. Highest output loses if expired/invalid/over policy/risk veto."""
from decimal import Decimal
def select_best_quote(quotes,out_price_usd,policy=None,risk_action="ALLOW_WITH_CAPS"):
 if risk_action=="REJECT": raise PermissionError("risk_hard_veto")
 valid=[]
 for q in quotes:
  if q.expired: continue
  if q.amount_out.base_units<=0 or q.min_amount_out.base_units<=0: continue
  if policy:
   try: policy.check(q.token_out.chain_id,q.provider,"0",q.raw.get("slippage_pct","0"),q.price_impact_pct)
   except PermissionError: continue
  valid.append(q)
 if not valid: raise ValueError("no_valid_quotes")
 return max(valid,key=lambda q:q.net_value_usd(out_price_usd))
def compare_split(single,split,extra_gas_usd,out_price_usd):
 """Split only if net benefit beats extra gas/complexity."""
 gain=sum(q.net_value_usd(out_price_usd) for q in split)-single.net_value_usd(out_price_usd)-Decimal(str(extra_gas_usd))
 return {"use_split":gain>0,"net_gain_usd":str(gain)}
