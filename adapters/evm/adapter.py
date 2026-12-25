"""EVM BSC/Ethereum/Base: 0x quote/build (API key required), RPC allowance/gas/receipt/nonce.
Separate network config/nonce per chain even when address shared."""
from decimal import Decimal
from adapters.base import ProviderAdapter,http_json,rpc,AdapterUnavailable
from shared.schemas.core import Money,Quote,NETWORKS
CHAIN_IDS={"bsc":56,"ethereum":1,"base":8453}
class EvmAdapter(ProviderAdapter):
 def __init__(self,network,rpc_url="",zerox_key=""):
  if network not in CHAIN_IDS: raise ValueError("unknown_evm_network")
  self.network=network; self.name=f"0x-{network}"; self.rpc_url=rpc_url; self.zerox_key=zerox_key
 def get_quote(self,token_in,token_out,amount_in:Money,taker="",slippage_bps=100):
  if not self.zerox_key: raise AdapterUnavailable("zerox_api_key_missing")
  url=(f"https://api.0x.org/swap/permit2/quote?chainId={CHAIN_IDS[self.network]}&sellToken={token_in.address}"
       f"&buyToken={token_out.address}&sellAmount={amount_in.base_units}&taker={taker}&slippageBps={int(slippage_bps)}")
  raw=http_json(url,headers={"0x-api-key":self.zerox_key,"0x-version":"v2"})
  if not raw.get("buyAmount"): raise AdapterUnavailable("zerox_quote_invalid")
  out=int(raw["buyAmount"]); min_out=int(raw.get("minBuyAmount",out))
  return Quote(self.name,token_in,token_out,amount_in,Money(out,18),Money(min_out,18),
    route=[raw.get("route",{})],raw={**raw,"slippage_pct":str(Decimal(slippage_bps)/100)})
 def build_transaction(self,quote,taker=""):
  tx=quote.raw.get("transaction")
  if not tx: raise AdapterUnavailable("zerox_transaction_missing")
  return tx
 def allowance(self,token,owner,spender):
  data="0xdd62ed3e"+owner[2:].rjust(64,"0")+spender[2:].rjust(64,"0")
  return int(rpc(self.rpc_url,"eth_call",[{"to":token,"data":data},"latest"]),16)
 def gas_estimate(self,tx): return int(rpc(self.rpc_url,"eth_estimateGas",[tx]),16)
 def nonce(self,address): return int(rpc(self.rpc_url,"eth_getTransactionCount",[address,"pending"]),16)
 def balance(self,address): return int(rpc(self.rpc_url,"eth_getBalance",[address,"latest"]),16)
 def get_transaction_status(self,tx_hash): return rpc(self.rpc_url,"eth_getTransactionReceipt",[tx_hash])
 def simulate_transaction(self,tx): return rpc(self.rpc_url,"eth_call",[tx,"latest"])
