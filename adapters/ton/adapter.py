"""TON adapter: own adapter, never EVM libs. Quote via STON.fi public API when reachable;
wallet contract address/signing requires TON SDK -> explicit blocker, never faked."""
from adapters.base import ProviderAdapter,http_json,AdapterUnavailable
from shared.schemas.core import Money,Quote
from decimal import Decimal
class TonAdapter(ProviderAdapter):
 name="stonfi"
 def __init__(self,api_base="https://api.ston.fi",rpc_url=""):
  self.api_base=api_base.rstrip("/"); self.rpc_url=rpc_url
 def get_quote(self,token_in,token_out,amount_in:Money,slippage_bps=100):
  raw=http_json(f"{self.api_base}/v1/swap/simulate","POST",
    {"offer_address":token_in.address,"ask_address":token_out.address,"units":str(amount_in.base_units),
     "slippage_tolerance":str(Decimal(slippage_bps)/10000)})
  out=raw.get("ask_units") or raw.get("amount_out")
  if not out: raise AdapterUnavailable("stonfi_quote_invalid_or_unavailable")
  out=int(out); min_out=int(raw.get("min_ask_units",out))
  return Quote("stonfi",token_in,token_out,amount_in,Money(out,9),Money(min_out,9),raw=raw)
 def build_transaction(self,*a,**k): raise AdapterUnavailable("ton_sdk_required_for_tx_build")
 def simulate_transaction(self,*a,**k): raise AdapterUnavailable("ton_sdk_required_for_simulation")
 def get_transaction_status(self,*a,**k):
  if not self.rpc_url: raise AdapterUnavailable("ton_rpc_url_missing")
  raise AdapterUnavailable("ton_indexer_status_not_configured")
 def wallet_address(self,*a,**k): raise AdapterUnavailable("ton_sdk_required_for_address_derivation")
