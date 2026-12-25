"""Provider adapter interface + HTTP/JSON-RPC clients with timeouts and validation.
Unavailable/key-needed integrations raise AdapterUnavailable; never fabricate responses."""
import json,urllib.request,urllib.error
class AdapterUnavailable(RuntimeError): pass
def http_json(url,method="GET",body=None,headers=None,timeout=15):
 data=json.dumps(body).encode() if body is not None else None
 req=urllib.request.Request(url,data=data,method=method,headers={"Content-Type":"application/json",**(headers or {})})
 try:
  with urllib.request.urlopen(req,timeout=timeout) as r: return json.loads(r.read().decode())
 except Exception as e: raise AdapterUnavailable(f"provider_unavailable:{type(e).__name__}") from e
def rpc(url,method,params,timeout=15):
 if not url: raise AdapterUnavailable("rpc_url_missing")
 out=http_json(url,"POST",{"jsonrpc":"2.0","id":1,"method":method,"params":params},timeout=timeout)
 if "error" in out: raise AdapterUnavailable(f"rpc_error:{out['error']}")
 return out.get("result")
class ProviderAdapter:
 name="base"
 def get_quote(self,*a,**k): raise AdapterUnavailable(f"{self.name}_quote_not_configured")
 def build_transaction(self,*a,**k): raise AdapterUnavailable(f"{self.name}_build_not_configured")
 def simulate_transaction(self,*a,**k): raise AdapterUnavailable(f"{self.name}_simulate_not_configured")
 def execute_transaction(self,*a,**k): raise PermissionError("execution_requires_signer_authorization")
 def get_transaction_status(self,*a,**k): raise AdapterUnavailable(f"{self.name}_status_not_configured")
