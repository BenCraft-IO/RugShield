"""Solana: Jupiter quote/swap-build + RPC simulate/status/balance. Signing via isolated signer only."""
from decimal import Decimal
from adapters.base import ProviderAdapter,http_json,rpc,AdapterUnavailable
from shared.schemas.core import TokenId,Money,Quote
class JupiterAdapter(ProviderAdapter):
 name="jupiter"
 def __init__(self,api_base="https://quote-api.jup.ag/v6",rpc_url="",api_key=""):
  self.api_base=api_base.rstrip("/"); self.rpc_url=rpc_url; self.api_key=api_key
 def get_quote(self,token_in,token_out,amount_in:Money,slippage_bps=100):
  url=(f"{self.api_base}/quote?inputMint={token_in.address}&outputMint={token_out.address}"
       f"&amount={amount_in.base_units}&slippageBps={int(slippage_bps)}")
  headers={"x-api-key":self.api_key} if self.api_key else {}
  raw=http_json(url,headers=headers)
  if not raw.get("outAmount"): raise AdapterUnavailable("jupiter_quote_invalid")
  out=int(raw["outAmount"]); min_out=int(raw.get("otherAmountThreshold",out))
  return Quote("jupiter",token_in,token_out,amount_in,Money(out,token_out_decimals(token_out)),
    Money(min_out,token_out_decimals(token_out)),price_impact_pct=Decimal(str(raw.get("priceImpactPct","0")))*100,
    route=raw.get("routePlan",[]),raw={**raw,"slippage_pct":str(Decimal(slippage_bps)/100)})
 def build_transaction(self,quote,user_public_key):
  return http_json(f"{self.api_base}/swap","POST",{"quoteResponse":quote.raw,"userPublicKey":user_public_key,
    "wrapAndUnwrapSol":True,"dynamicComputeUnitLimit":True})
 def simulate_transaction(self,tx_base64):
  return rpc(self.rpc_url,"simulateTransaction",[tx_base64,{"encoding":"base64","sigVerify":False}])
 def get_transaction_status(self,signature):
  return rpc(self.rpc_url,"getSignatureStatuses",[[signature],{"searchTransactionHistory":True}])
 def balance(self,address): return rpc(self.rpc_url,"getBalance",[address])
def token_out_decimals(token): return getattr(token,"decimals",6)
